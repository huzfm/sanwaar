import { ACCOUNT, TXN, TXN2 } from '#src/config/ledger.js';
import { payoutModel } from '#src/models/payout.model.js';
import { orderItemModel } from '#src/models/order.model.js';
import { codModel } from '#src/models/delivery.model.js';
import { artistBookingModel, artistModel } from '#src/models/artist.model.js';
import { vendorModel } from '#src/models/vendor.model.js';
import { db, transaction } from '#src/models/db.js';
import { gateway } from '#src/integrations/payments/index.js';
import { ApiError } from '#src/utils/ApiError.js';
import { formatPaise } from '#src/utils/money.js';
import { logger } from '#src/utils/logger.js';
import { ledgerService } from './ledger.service.js';
import { settingsService } from './settings.service.js';
import { notificationService } from './notification.service.js';
import { auditService, AUDIT } from './audit.service.js';

/** Vendor money is only payable once the customer has it AND Sanwaar has the funds. */
async function fundsCleared(order) {
  if (order.paymentMethod === 'ONLINE')
    return ['PAID', 'PARTIALLY_REFUNDED'].includes(order.paymentStatus);
  return codModel.isOrderCashReconciled(order.id);
}
const eligibleStatus = (item) =>
  item.mode === 'RENT'
    ? [
        'DELIVERED',
        'RETURN_SCHEDULED',
        'PICKED_UP',
        'RETURN_QC',
        'RETURNED_TO_VENDOR',
        'COMPLETED',
      ].includes(item.status)
    : item.status === 'COMPLETED';

export const payoutService = {
  /** Unpaid, eligible lines for a vendor (manual bank payouts). */
  async vendorStatement(vendorId) {
    const items = await orderItemModel.payableForVendor(vendorId);
    const lines = [];
    for (const i of items)
      if (eligibleStatus(i) && (await fundsCleared(i.order)))
        lines.push({ kind: 'SALE', item: i, amountPaise: i.vendorPayablePaise });
    const adjustments = await db.orderItem.findMany({
      where: {
        vendorId,
        vendorAdjustmentPaise: { gt: 0 },
        adjustmentPayoutId: null,
        deposit: {
          status: { in: ['REFUNDED', 'PARTIALLY_REFUNDED', 'FORFEITED', 'REFUND_PENDING'] },
        },
      },
      include: { order: { select: { orderNumber: true } } },
    });
    for (const a of adjustments)
      lines.push({ kind: 'DEPOSIT_DEDUCTION', item: a, amountPaise: a.vendorAdjustmentPaise });
    return { lines, totalPaise: lines.reduce((s, l) => s + l.amountPaise, 0) };
  },

  async createVendorPayout(vendorId, ctx) {
    const vendor = await vendorModel.findById(vendorId);
    if (!vendor) throw ApiError.notFound('Vendor not found');
    if (vendor.kyc?.status !== 'VERIFIED')
      throw ApiError.conflict('Vendor KYC must be verified before payouts');
    const { lines, totalPaise } = await this.vendorStatement(vendorId);
    const { minPayoutPaise } = await settingsService.get('payout');
    if (totalPaise <= 0 || totalPaise < minPayoutPaise)
      throw ApiError.conflict(`Nothing to pay yet (minimum ${formatPaise(minPayoutPaise)})`);
    const payout = await transaction(async (tx) => {
      const p = await payoutModel.create(
        {
          payeeType: 'VENDOR',
          payeeId: vendorId,
          method: 'MANUAL_BANK',
          amountPaise: totalPaise,
          createdById: ctx.actorId,
          periodEnd: new Date(),
        },
        tx,
      );
      const sale = lines.filter((l) => l.kind === 'SALE').map((l) => l.item.id);
      const adj = lines.filter((l) => l.kind === 'DEPOSIT_DEDUCTION').map((l) => l.item.id);
      const a = await tx.orderItem.updateMany({
        where: { id: { in: sale }, payoutId: null },
        data: { payoutId: p.id },
      });
      const b = await tx.orderItem.updateMany({
        where: { id: { in: adj }, adjustmentPayoutId: null },
        data: { adjustmentPayoutId: p.id },
      });
      if (a.count !== sale.length || b.count !== adj.length)
        throw ApiError.conflict('Statement changed, please retry');
      return p;
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.PAYOUT_CREATED,
      entityType: 'payout',
      entityId: payout.id,
      metadata: { vendorId, amount: totalPaise },
    });
    return payout;
  },

  async artistStatement(artistId) {
    const bookings = await artistBookingModel.payableForArtist(artistId);
    return {
      lines: bookings.map((b) => ({
        kind: 'BOOKING',
        booking: b,
        amountPaise: b.artistPayablePaise,
      })),
      totalPaise: bookings.reduce((s, b) => s + b.artistPayablePaise, 0),
    };
  },

  async createArtistPayout(artistId, ctx) {
    const artist = await artistModel.findById(artistId);
    if (!artist) throw ApiError.notFound('Artist not found');
    const { lines, totalPaise } = await this.artistStatement(artistId);
    if (totalPaise <= 0) throw ApiError.conflict('Nothing to pay yet');
    const payout = await transaction(async (tx) => {
      const p = await payoutModel.create(
        {
          payeeType: 'ARTIST',
          payeeId: artistId,
          method: 'MANUAL_BANK',
          amountPaise: totalPaise,
          createdById: ctx.actorId,
          periodEnd: new Date(),
        },
        tx,
      );
      const ids = lines.map((l) => l.booking.id);
      const r = await tx.artistBooking.updateMany({
        where: { id: { in: ids }, payoutId: null },
        data: { payoutId: p.id },
      });
      if (r.count !== ids.length) throw ApiError.conflict('Statement changed, please retry');
      return p;
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.PAYOUT_CREATED,
      entityType: 'payout',
      entityId: payout.id,
      metadata: { artistId, amount: totalPaise },
    });
    return payout;
  },

  /** Mark a manual payout paid (bank transfer done outside the system); posts the ledger. */
  async setStatus(id, { status, reference, notes }, ctx) {
    const p = await payoutModel.findById(id);
    if (!p) throw ApiError.notFound('Payout not found');
    const allowed = {
      PENDING: ['PROCESSING', 'PAID', 'CANCELLED'],
      PROCESSING: ['PAID', 'FAILED'],
      FAILED: [],
      PAID: [],
      CANCELLED: [],
    };
    if (!allowed[p.status].includes(status))
      throw ApiError.conflict(`Cannot move payout from ${p.status} to ${status}`);
    if (status === 'PAID' && !reference)
      throw ApiError.validation([{ path: 'reference', message: 'Bank/UTR reference is required' }]);
    await transaction(async (tx) => {
      const res = await payoutModel.transition(
        id,
        [p.status],
        {
          status,
          reference: reference ?? p.reference,
          notes: notes ?? p.notes,
          ...(status === 'PAID' ? { paidAt: new Date() } : {}),
        },
        tx,
      );
      if (res.count === 0) throw ApiError.conflict('Payout changed, retry');
      if (status === 'PAID') {
        await ledgerService.post(tx, {
          txnType: p.payeeType === 'VENDOR' ? TXN.VENDOR_PAYOUT : TXN.ARTIST_PAYOUT,
          payoutId: id,
          createdById: ctx.actorId,
          memo: `Payout ${reference}`,
          lines: [
            {
              account: p.payeeType === 'VENDOR' ? ACCOUNT.VENDOR_PAYABLE : ACCOUNT.ARTIST_PAYABLE,
              ref: p.payeeId,
              dr: p.amountPaise,
            },
            { account: ACCOUNT.BANK, cr: p.amountPaise },
          ],
        });
      }
      if (['FAILED', 'CANCELLED'].includes(status)) {
        await tx.orderItem.updateMany({ where: { payoutId: id }, data: { payoutId: null } });
        await tx.orderItem.updateMany({
          where: { adjustmentPayoutId: id },
          data: { adjustmentPayoutId: null },
        });
        await tx.artistBooking.updateMany({ where: { payoutId: id }, data: { payoutId: null } });
      }
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.PAYOUT_STATUS,
      entityType: 'payout',
      entityId: id,
      metadata: { from: p.status, to: status, reference },
    });
    if (status === 'PAID') {
      const userId =
        p.payeeType === 'VENDOR'
          ? (await vendorModel.findById(p.payeeId))?.userId
          : (await artistModel.findById(p.payeeId))?.userId;
      if (userId)
        await notificationService.notify({
          userId,
          template: 'PAYOUT_PAID',
          data: { amount: formatPaise(p.amountPaise), reference },
          channels: ['IN_APP'],
        });
    }
    return payoutModel.findById(id);
  },

  list: (args) => payoutModel.list(args),
  get: async (id) => {
    const p = await payoutModel.findById(id);
    if (!p) throw ApiError.notFound('Payout not found');
    return p;
  },

  /**
   * Release Route transfers held for vendor shares once every item in the transfer is eligible
   * (rentals: delivered; purchases: return window closed). Records a ROUTE_TRANSFER payout.
   */
  async releaseTransfersForItems(orderItemIds) {
    const items = await db.orderItem.findMany({
      where: { id: { in: orderItemIds }, razorpayTransferId: { not: null }, payoutId: null },
    });
    const transferIds = [...new Set(items.map((i) => i.razorpayTransferId))];
    for (const transferId of transferIds) {
      const group = await db.orderItem.findMany({
        where: { razorpayTransferId: transferId },
        include: { order: true },
      });
      const live = group.filter((i) => !['CANCELLED', 'REFUNDED', 'QC_FAILED'].includes(i.status));
      if (!live.length || !live.every(eligibleStatus) || live.some((i) => i.payoutId)) continue;
      try {
        await gateway.releaseTransfer(transferId);
      } catch (err) {
        logger.error({ err, transferId }, 'transfer release failed');
        throw err; // job retries
      }
      const amount = live.reduce((s, i) => s + i.vendorPayablePaise, 0);
      await transaction(async (tx) => {
        const p = await payoutModel.create(
          {
            payeeType: 'VENDOR',
            payeeId: live[0].vendorId,
            method: 'ROUTE_TRANSFER',
            status: 'PAID',
            amountPaise: amount,
            reference: transferId,
            paidAt: new Date(),
          },
          tx,
        );
        await tx.orderItem.updateMany({
          where: { id: { in: live.map((i) => i.id) } },
          data: { payoutId: p.id },
        });
        await ledgerService.post(tx, {
          txnType: TXN2.ROUTE_TRANSFER_RELEASED,
          orderId: live[0].orderId,
          payoutId: p.id,
          lines: [
            { account: ACCOUNT.VENDOR_PAYABLE, ref: live[0].vendorId, dr: amount },
            { account: ACCOUNT.GATEWAY_CLEARING, cr: amount },
          ],
        });
      });
    }
  },
};
