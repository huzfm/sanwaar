import { ACCOUNT, TXN } from '#src/config/ledger.js';
import { artistBookingModel, artistModel, artistServiceModel } from '#src/models/artist.model.js';
import { orderModel } from '#src/models/order.model.js';
import { paymentModel } from '#src/models/payment.model.js';
import { payoutModel } from '#src/models/payout.model.js';
import { sequenceModel } from '#src/models/sequence.model.js';
import { transaction } from '#src/models/db.js';
import { gateway } from '#src/integrations/payments/index.js';
import { getQueue, QUEUE } from '#src/jobs/queues.js';
import { ApiError } from '#src/utils/ApiError.js';
import { applyBps, formatPaise } from '#src/utils/money.js';
import { toIstYmd } from '#src/utils/dates.js';
import { logger } from '#src/utils/logger.js';
import { addressService } from './address.service.js';
import { cityService } from './city.service.js';
import { settingsService } from './settings.service.js';
import { pricing } from './pricing.service.js';
import { artistService } from './artist.service.js';
import { ledgerService } from './ledger.service.js';
import { notificationService } from './notification.service.js';
import { auditService, AUDIT } from './audit.service.js';

const OVERLAP = 'artist_bookings_no_overlap';
const isOverlap = (err) =>
  `${err?.message ?? ''} ${JSON.stringify(err?.meta ?? {})}`.match(
    /23P01|exclusion constraint|artist_bookings_no_overlap/,
  ) !== null || String(err?.message).includes(OVERLAP);
const whenText = (d) =>
  new Date(d).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

const recognition = (b) => [
  { account: ACCOUNT.CUSTOMER_RECEIVABLE, ref: b.customerId, dr: b.totalPaise },
  { account: ACCOUNT.ARTIST_PAYABLE, ref: b.artistId, cr: b.artistPayablePaise },
  { account: ACCOUNT.COMMISSION_REVENUE, cr: b.commissionPaise },
  { account: ACCOUNT.TAX_PAYABLE, cr: b.taxPaise },
];

export const artistBookingService = {
  /** Create a booking hold + payment. The DB exclusion constraint makes double-booking impossible. */
  async create(user, input, idempotencyKey, ctx) {
    const existing = await artistBookingModel.findByIdempotency(user.id, idempotencyKey);
    if (existing) return { booking: existing, payment: await this.paymentIntent(existing) };

    const artist = await artistModel.findById(input.artistId);
    if (!artist?.active) throw ApiError.notFound('Artist not found');
    const service = await artistServiceModel.findActive(input.serviceId, artist.id);
    if (!service) throw ApiError.notFound('Service not found');

    const startsAt = new Date(input.startsAt);
    const slots = await artistService.slots(artist.id, service.id, toIstYmd(startsAt));
    if (!slots.some((s) => new Date(s.startsAt).getTime() === startsAt.getTime()))
      throw ApiError.conflict('This time slot is not available');

    let address = null;
    let pincode = null;
    let travelFee = 0;
    if (input.locationType === 'CUSTOMER_ADDRESS') {
      const a = await addressService.get(user.id, input.addressId);
      const area = await cityService.checkPincode(a.pincode);
      if (!area.serviceable || area.city.id !== artist.cityId)
        throw new ApiError(422, 'NOT_SERVICEABLE', 'This artist does not travel to this address');
      if (artist.servicePincodes.length && !artist.servicePincodes.includes(a.pincode))
        throw new ApiError(422, 'NOT_SERVICEABLE', 'This artist does not travel to this pincode');
      address = {
        name: a.name,
        phone: a.phone,
        line1: a.line1,
        line2: a.line2,
        landmark: a.landmark,
        city: a.city,
        state: a.state,
        pincode: a.pincode,
      };
      pincode = a.pincode;
      travelFee = artist.travelFeePaise;
    } else if (!artist.studioAddress) {
      throw ApiError.badRequest('This artist does not offer studio appointments');
    } else {
      address = artist.studioAddress;
    }
    if (input.linkedOrderId && !(await orderModel.findForCustomer(input.linkedOrderId, user.id)))
      throw ApiError.notFound('Linked order not found');

    const [tax, checkout, commission, cfg] = await Promise.all(
      ['tax', 'checkout', 'commission', 'artist'].map((k) => settingsService.get(k)),
    );
    const base = service.pricePaise + travelFee;
    const t = pricing.tax(base, tax.servicesRateBps, checkout.pricesIncludeTax);
    const bps = artist.commissionBps ?? commission.artistDefaultBps;
    const c = pricing.commission(t.taxableValuePaise, bps);
    const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
    const holdMs = cfg.holdMinutes * 60_000;

    let booking;
    try {
      booking = await transaction(async (tx) => {
        await artistModel.lock(artist.id, tx);
        const n = await sequenceModel.next(`booking:${toIstYmd(new Date()).slice(2, 7)}`, tx);
        return artistBookingModel.create(
          {
            bookingNumber: `SWB${toIstYmd(new Date()).slice(2, 7).replace('-', '')}${String(n).padStart(4, '0')}`,
            customerId: user.id,
            artistId: artist.id,
            serviceId: service.id,
            linkedOrderId: input.linkedOrderId ?? null,
            startsAt,
            endsAt,
            blockedUntil: new Date(endsAt.getTime() + artist.bufferMinutes * 60_000),
            locationType: input.locationType,
            address,
            pincode,
            servicePricePaise: service.pricePaise,
            travelFeePaise: travelFee,
            taxRateBps: tax.servicesRateBps,
            taxPaise: t.taxPaise,
            totalPaise: t.unitPricePaise,
            commissionBps: bps,
            commissionPaise: c.commissionPaise,
            artistPayablePaise: c.payablePaise,
            holdExpiresAt: new Date(Date.now() + holdMs),
            idempotencyKey,
            notes: input.notes ?? null,
          },
          tx,
        );
      });
    } catch (err) {
      if (isOverlap(err))
        throw ApiError.conflict('This time slot was just booked. Please choose another.');
      throw err;
    }
    await getQueue(QUEUE.HOLD_EXPIRY).add(
      'booking',
      { bookingId: booking.id },
      { delay: holdMs + 5000, jobId: `booking-${booking.id}` },
    );
    const { paymentService } = await import('./payment.service.js');
    await paymentService
      .createForBooking(booking)
      .catch((err) => logger.error({ err }, 'gateway order for booking failed'));
    await auditService.record({
      ...ctx,
      action: 'artist_booking.created',
      entityType: 'artist_booking',
      entityId: booking.id,
    });
    const fresh = await artistBookingModel.findForCustomer(booking.id, user.id);
    return { booking: fresh, payment: await this.paymentIntent(fresh) };
  },

  async paymentIntent(b) {
    if (!b || b.status !== 'PENDING' || b.paymentStatus !== 'UNPAID') return null;
    const p = (b.payments ?? []).find((x) => x.status === 'CREATED');
    return p
      ? {
          provider: p.provider,
          keyId: gateway.keyId,
          providerOrderId: p.providerOrderId,
          amountPaise: p.amountPaise,
        }
      : null;
  },

  async retryPayment(userId, id) {
    const b = await artistBookingModel.findForCustomer(id, userId);
    if (!b) throw ApiError.notFound('Booking not found');
    if (b.status !== 'PENDING' || b.paymentStatus !== 'UNPAID')
      throw ApiError.conflict('This booking does not need payment');
    if (b.holdExpiresAt < new Date())
      throw ApiError.conflict('This booking hold has expired. Please book again.');
    let intent = await this.paymentIntent(b);
    if (!intent) {
      const { paymentService } = await import('./payment.service.js');
      await paymentService.createForBooking(b);
      intent = await this.paymentIntent(await artistBookingModel.findForCustomer(id, userId));
    }
    return intent;
  },

  /** Called by the payment service inside its transaction. */
  async onPaymentCaptured(tx, payment) {
    await tx.$queryRaw`SELECT id FROM artist_bookings WHERE id = ${payment.artistBookingId}::uuid FOR UPDATE`;
    const b = await tx.artistBooking.findUnique({ where: { id: payment.artistBookingId } });
    if (b.status === 'CANCELLED') {
      await tx.artistBooking.update({ where: { id: b.id }, data: { paymentStatus: 'PAID' } });
      return { refundNeeded: true };
    }
    await tx.artistBooking.update({
      where: { id: b.id },
      data: { status: 'CONFIRMED', paymentStatus: 'PAID', holdExpiresAt: null },
    });
    await ledgerService.post(tx, {
      txnType: TXN.ARTIST_BOOKING_PAYMENT,
      artistBookingId: b.id,
      memo: 'booking recognised',
      lines: recognition(b),
    });
    return {
      afterCommit: async () => {
        const full = await artistBookingModel.findById(b.id);
        const data = {
          bookingNumber: b.bookingNumber,
          artist: full.artist.displayName,
          service: full.service.name,
          when: whenText(b.startsAt),
        };
        await notificationService.notify({
          userId: b.customerId,
          template: 'BOOKING_CONFIRMED',
          data,
        });
        await notificationService.notify({
          userId: full.artist.userId,
          template: 'ARTIST_NEW_BOOKING',
          data,
          channels: ['IN_APP'],
        });
        if (full.artist.razorpayLinkedAccountId && payment.providerPaymentId) {
          try {
            const [t] = await gateway.createTransfers(payment.providerPaymentId, [
              {
                account: full.artist.razorpayLinkedAccountId,
                amountPaise: b.artistPayablePaise,
                onHold: true,
                notes: { bookingId: b.id },
              },
            ]);
            if (t) await artistBookingModel.update(b.id, { razorpayTransferId: t.id });
          } catch (err) {
            logger.error({ err, bookingId: b.id }, 'artist transfer failed; will be paid manually');
          }
        }
      },
    };
  },

  /**
   * Cancel. Customers get the refund tier for how early they cancel; ops/artist cancellations are
   * fully refunded. The retained part stays payable to the artist (minus commission).
   * @param {'CUSTOMER'|'OPS'|'ARTIST'} actor
   */
  async cancel(id, { actor, actorId, reason, customerId, artistId }, ctx = {}) {
    const b = await artistBookingModel.findById(id);
    if (!b || (customerId && b.customerId !== customerId) || (artistId && b.artistId !== artistId))
      throw ApiError.notFound('Booking not found');
    if (!['PENDING', 'CONFIRMED'].includes(b.status))
      throw ApiError.conflict('This booking cannot be cancelled');
    const cfg = await settingsService.get('artist');
    let refundBps = 10_000;
    if (actor === 'CUSTOMER') {
      const hours = (b.startsAt.getTime() - Date.now()) / 3_600_000;
      const tiers = [...cfg.cancellationTiers].sort((x, y) => y.hoursBefore - x.hoursBefore);
      refundBps = (tiers.find((t) => hours >= t.hoursBefore) ?? { refundBps: 0 }).refundBps;
    }
    const paid = b.paymentStatus === 'PAID';
    const refund = paid ? applyBps(b.totalPaise, refundBps) : 0;
    const retained = paid ? b.totalPaise - refund : 0;
    const keepCommission = paid ? Math.round((b.commissionPaise * retained) / b.totalPaise) : 0;
    const keepTax = paid ? Math.round((b.taxPaise * retained) / b.totalPaise) : 0;
    const keepArtist = retained - keepCommission - keepTax;

    await transaction(async (tx) => {
      const res = await artistBookingModel.transition(
        id,
        ['PENDING', 'CONFIRMED'],
        {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: reason ?? null,
          cancelledById: actorId ?? null,
          holdExpiresAt: null,
        },
        tx,
      );
      if (res.count === 0) throw ApiError.conflict('Booking already updated');
      if (paid) {
        await ledgerService.post(tx, {
          txnType: TXN.ARTIST_BOOKING_REFUND,
          artistBookingId: id,
          memo: `cancellation (${refundBps / 100}% refund)`,
          lines: [
            {
              account: ACCOUNT.ARTIST_PAYABLE,
              ref: b.artistId,
              dr: b.artistPayablePaise - keepArtist,
            },
            { account: ACCOUNT.COMMISSION_REVENUE, dr: b.commissionPaise - keepCommission },
            { account: ACCOUNT.TAX_PAYABLE, dr: b.taxPaise - keepTax },
            { account: ACCOUNT.CUSTOMER_RECEIVABLE, ref: b.customerId, cr: refund },
          ],
        });
        await tx.artistBooking.update({
          where: { id },
          data: {
            artistPayablePaise: keepArtist,
            commissionPaise: keepCommission,
            taxPaise: keepTax,
            razorpayTransferId: null,
          },
        });
      }
      await auditService.record(
        {
          ...ctx,
          action: AUDIT.BOOKING_STATUS,
          entityType: 'artist_booking',
          entityId: id,
          metadata: { to: 'CANCELLED', actor, refund, reason },
        },
        tx,
      );
    });
    if (b.razorpayTransferId)
      await gateway
        .reverseTransfer(b.razorpayTransferId)
        .catch((err) => logger.error({ err }, 'artist transfer reversal failed'));
    if (refund > 0) {
      const { paymentService } = await import('./payment.service.js');
      for (const p of await paymentModel.capturedForBooking(id))
        await paymentService.refund(p.id, refund, reason ?? 'Booking cancelled', actorId);
    }
    if (paid || actor !== 'CUSTOMER') {
      await notificationService.notify({
        userId: b.customerId,
        template: 'BOOKING_CANCELLED',
        data: { bookingNumber: b.bookingNumber, refund: formatPaise(refund) },
      });
    }
    return artistBookingModel.findById(id);
  },

  /** Artist (or ops) marks the appointment done or a customer no-show; releases the artist's transfer. */
  async finish(id, { outcome, artistId }, ctx) {
    const b = await artistBookingModel.findById(id);
    if (!b || (artistId && b.artistId !== artistId)) throw ApiError.notFound('Booking not found');
    if (b.status !== 'CONFIRMED') throw ApiError.conflict('Only confirmed bookings can be closed');
    if (b.startsAt > new Date()) throw ApiError.conflict('The appointment has not started yet');
    const status = outcome === 'NO_SHOW' ? 'NO_SHOW' : 'COMPLETED';
    const res = await artistBookingModel.transition(id, ['CONFIRMED'], {
      status,
      completedAt: new Date(),
    });
    if (res.count === 0) throw ApiError.conflict('Booking already updated');
    await auditService.record({
      ...ctx,
      action: AUDIT.BOOKING_STATUS,
      entityType: 'artist_booking',
      entityId: id,
      metadata: { to: status },
    });
    if (b.razorpayTransferId) {
      try {
        await gateway.releaseTransfer(b.razorpayTransferId);
        await transaction(async (tx) => {
          const p = await payoutModel.create(
            {
              payeeType: 'ARTIST',
              payeeId: b.artistId,
              method: 'ROUTE_TRANSFER',
              status: 'PAID',
              amountPaise: b.artistPayablePaise,
              reference: b.razorpayTransferId,
              paidAt: new Date(),
            },
            tx,
          );
          await tx.artistBooking.update({ where: { id }, data: { payoutId: p.id } });
          await ledgerService.post(tx, {
            txnType: TXN.ARTIST_PAYOUT,
            artistBookingId: id,
            payoutId: p.id,
            lines: [
              { account: ACCOUNT.ARTIST_PAYABLE, ref: b.artistId, dr: b.artistPayablePaise },
              { account: ACCOUNT.GATEWAY_CLEARING, cr: b.artistPayablePaise },
            ],
          });
        });
      } catch (err) {
        logger.error({ err, bookingId: id }, 'artist transfer release failed; pay manually');
      }
    }
    return artistBookingModel.findById(id);
  },

  async expireHold(id) {
    const b = await artistBookingModel.findById(id);
    if (
      !b ||
      b.status !== 'PENDING' ||
      b.paymentStatus !== 'UNPAID' ||
      b.holdExpiresAt > new Date()
    )
      return false;
    await artistBookingModel.transition(id, ['PENDING'], {
      status: 'CANCELLED',
      cancelledAt: new Date(),
      cancelReason: 'Payment not completed in time',
    });
    return true;
  },

  listForCustomer: (customerId, page) =>
    artistBookingModel.listForCustomer({ customerId, ...page }),
  async getForCustomer(customerId, id) {
    const b = await artistBookingModel.findForCustomer(id, customerId);
    if (!b) throw ApiError.notFound('Booking not found');
    return b;
  },
  listForArtist: (artistId, args) => artistBookingModel.listForArtist({ artistId, ...args }),
  async getForArtist(artistId, id) {
    const b = await artistBookingModel.findForArtist(id, artistId);
    if (!b) throw ApiError.notFound('Booking not found');
    return b;
  },
  listAdmin: (args) => artistBookingModel.listAdmin(args),
};
