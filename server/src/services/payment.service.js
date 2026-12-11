import { ACCOUNT, TXN2, TXN } from '#src/config/ledger.js';
import { paymentModel, refundModel, webhookEventModel } from '#src/models/payment.model.js';
import { orderModel } from '#src/models/order.model.js';
import { transaction } from '#src/models/db.js';
import { gateway } from '#src/integrations/payments/index.js';
import { ApiError } from '#src/utils/ApiError.js';
import { logger } from '#src/utils/logger.js';
import { isProd } from '#src/config/env.js';
import { ledgerService } from './ledger.service.js';
import { orderService } from './order.service.js';
import { riskService } from './risk.service.js';
import { auditService, AUDIT } from './audit.service.js';

const WEBHOOK_MAX_AGE_SEC = 3 * 24 * 3600;

/**
 * Payments: server-side confirmation only. A payment counts when the webhook (signature
 * verified) or a server-side fetch from the gateway says it is captured for the expected amount;
 * the browser's success callback alone is never trusted.
 */
export const paymentService = {
  async createForOrder(order, amountPaise, purpose) {
    const g = await gateway.createOrder({
      amountPaise,
      receipt: order.orderNumber,
      notes: { orderId: order.id, purpose },
    });
    if (g.amount !== amountPaise) throw new Error('Gateway amount mismatch');
    return paymentModel.create({
      orderId: order.id,
      purpose,
      provider: gateway.name,
      providerOrderId: g.id,
      amountPaise,
      status: 'CREATED',
    });
  },

  async createForBooking(booking) {
    const g = await gateway.createOrder({
      amountPaise: booking.totalPaise,
      receipt: booking.bookingNumber,
      notes: { bookingId: booking.id, purpose: 'ARTIST_BOOKING' },
    });
    if (g.amount !== booking.totalPaise) throw new Error('Gateway amount mismatch');
    return paymentModel.create({
      artistBookingId: booking.id,
      purpose: 'ARTIST_BOOKING',
      provider: gateway.name,
      providerOrderId: g.id,
      amountPaise: booking.totalPaise,
      status: 'CREATED',
    });
  },

  /**
   * Client returns from checkout. Verify the signature, then confirm with the gateway itself.
   * The caller must own the order/booking the payment belongs to.
   */
  async verifyCheckout(user, { providerOrderId, providerPaymentId, signature }) {
    const payment = await paymentModel.findByProviderOrderId(providerOrderId);
    if (!payment) throw ApiError.notFound('Payment not found');
    const owner = payment.orderId
      ? (await orderModel.findById(payment.orderId))?.customerId
      : (
          await (
            await import('#src/models/artist.model.js')
          ).artistBookingModel.findById(payment.artistBookingId)
        )?.customerId;
    if (owner !== user.id) throw ApiError.notFound('Payment not found');
    if (
      !gateway.verifyCheckoutSignature({
        orderId: providerOrderId,
        paymentId: providerPaymentId,
        signature,
      })
    ) {
      throw ApiError.badRequest('Payment verification failed');
    }
    const remote = await gateway.fetchPayment(providerPaymentId);
    if (remote.order_id !== providerOrderId)
      throw ApiError.badRequest('Payment verification failed');
    if (remote.status === 'captured') {
      await this.handleCaptured({
        providerOrderId,
        providerPaymentId,
        amountPaise: remote.amount,
        method: remote.method,
      });
    } else if (remote.status === 'failed') {
      await this.handleFailed({
        providerOrderId,
        providerPaymentId,
        reason: remote.error_description,
      });
    }
    return { status: remote.status, paymentId: payment.id };
  },

  /**
   * Idempotent capture handler shared by webhook, verify and reconciliation paths.
   * Exactly one caller wins the CREATED -> CAPTURED transition; the rest are no-ops.
   */
  async handleCaptured({ providerOrderId, providerPaymentId, amountPaise, method }) {
    const payment = await paymentModel.findByProviderOrderId(providerOrderId);
    if (!payment) {
      logger.warn({ providerOrderId }, 'capture for unknown payment');
      return { ignored: true };
    }
    if (amountPaise !== payment.amountPaise) {
      logger.error(
        { paymentId: payment.id, expected: payment.amountPaise, got: amountPaise },
        'captured amount mismatch',
      );
      await paymentModel.update(payment.id, { failureReason: `amount mismatch: ${amountPaise}` });
      return { ignored: true };
    }
    let afterCommit = null;
    let refundNeeded = false;
    const processed = await transaction(async (tx) => {
      const won = await paymentModel.markCaptured(
        payment.id,
        { providerPaymentId, method: method ?? null, failureReason: null },
        tx,
      );
      if (won.count === 0) return false;
      const customerId = payment.orderId
        ? (
            await tx.order.findUnique({
              where: { id: payment.orderId },
              select: { customerId: true },
            })
          ).customerId
        : (
            await tx.artistBooking.findUnique({
              where: { id: payment.artistBookingId },
              select: { customerId: true },
            })
          ).customerId;
      await ledgerService.post(tx, {
        txnType:
          payment.purpose === 'ARTIST_BOOKING' ? TXN.ARTIST_BOOKING_PAYMENT : TXN2.ORDER_PAYMENT,
        orderId: payment.orderId ?? undefined,
        artistBookingId: payment.artistBookingId ?? undefined,
        paymentId: payment.id,
        lines: [
          { account: ACCOUNT.GATEWAY_CLEARING, dr: payment.amountPaise },
          { account: ACCOUNT.CUSTOMER_RECEIVABLE, ref: customerId, cr: payment.amountPaise },
        ],
      });
      if (payment.orderId) {
        const r = await orderService.onPaymentCaptured(tx, payment);
        refundNeeded = Boolean(r.refundNeeded);
        afterCommit = r.afterCommit ?? null;
      } else {
        const { artistBookingService } = await import('./artistBooking.service.js');
        const r = await artistBookingService.onPaymentCaptured(tx, payment);
        refundNeeded = Boolean(r.refundNeeded);
        afterCommit = r.afterCommit ?? null;
      }
      return true;
    });
    if (!processed) return { duplicate: true };
    if (afterCommit) await afterCommit();
    if (refundNeeded) {
      // Paid after the hold expired / order was cancelled: give the money back automatically.
      await this.refund(
        payment.id,
        payment.amountPaise,
        'Payment received after checkout expired',
      ).catch((err) => logger.error({ err, paymentId: payment.id }, 'auto-refund failed'));
    }
    return { captured: true };
  },

  async handleFailed({ providerOrderId, providerPaymentId, reason }) {
    const payment = await paymentModel.findByProviderOrderId(providerOrderId);
    if (!payment || payment.status !== 'CREATED') return;
    await paymentModel.update(payment.id, {
      status: 'FAILED',
      providerPaymentId: providerPaymentId ?? null,
      failureReason: reason?.slice(0, 300) ?? 'failed',
    });
    // The customer can retry: a fresh gateway order is created on the next attempt.
    const customerId = payment.orderId
      ? (await orderModel.findById(payment.orderId))?.customerId
      : (
          await (
            await import('#src/models/artist.model.js')
          ).artistBookingModel.findById(payment.artistBookingId)
        )?.customerId;
    if (customerId) await riskService.checkFailedPayments(customerId);
  },

  /**
   * Refund part or all of a captured payment through the gateway and record it in the ledger.
   * @returns {Promise<number>} amount refunded
   */
  async refund(paymentId, amountPaise, reason, actorId = null) {
    const payment = await paymentModel.findById(paymentId);
    if (!payment || !['CAPTURED', 'PARTIALLY_REFUNDED'].includes(payment.status)) return 0;
    const refundable = payment.amountPaise - payment.refundedPaise;
    const amount = Math.min(refundable, amountPaise);
    if (amount <= 0) return 0;
    const row = await refundModel.create({
      paymentId,
      amountPaise: amount,
      reason,
      method: 'GATEWAY',
      createdById: actorId,
    });
    let remote;
    try {
      remote = await gateway.refund(payment.providerPaymentId, amount, {
        reason: reason.slice(0, 200),
      });
    } catch (err) {
      await refundModel.update(row.id, { status: 'FAILED' });
      throw err;
    }
    await transaction(async (tx) => {
      await refundModel.update(
        row.id,
        {
          providerRefundId: remote.id,
          status: remote.status === 'processed' ? 'PROCESSED' : 'PENDING',
        },
        tx,
      );
      const refunded = payment.refundedPaise + amount;
      await paymentModel.update(
        paymentId,
        {
          refundedPaise: refunded,
          status: refunded >= payment.amountPaise ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
        },
        tx,
      );
      let customerId;
      if (payment.orderId) {
        const o = await tx.order.update({
          where: { id: payment.orderId },
          data: { refundedPaise: { increment: amount } },
        });
        customerId = o.customerId;
        await tx.order.update({
          where: { id: o.id },
          data: {
            paymentStatus: o.refundedPaise >= o.paidPaise ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          },
        });
      } else {
        const b = await tx.artistBooking.update({
          where: { id: payment.artistBookingId },
          data: { refundedPaise: { increment: amount } },
        });
        customerId = b.customerId;
        await tx.artistBooking.update({
          where: { id: b.id },
          data: {
            paymentStatus: b.refundedPaise >= b.totalPaise ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          },
        });
      }
      await ledgerService.post(tx, {
        txnType:
          payment.purpose === 'ARTIST_BOOKING' ? TXN.ARTIST_BOOKING_REFUND : TXN.ORDER_REFUND,
        orderId: payment.orderId ?? undefined,
        artistBookingId: payment.artistBookingId ?? undefined,
        paymentId,
        memo: reason,
        createdById: actorId,
        lines: [
          { account: ACCOUNT.CUSTOMER_RECEIVABLE, ref: customerId, dr: amount },
          { account: ACCOUNT.GATEWAY_CLEARING, cr: amount },
        ],
      });
    });
    await auditService.record({
      actorId,
      action: AUDIT.REFUND_ISSUED,
      entityType: 'payment',
      entityId: paymentId,
      metadata: { amount, reason },
    });
    return amount;
  },

  /** Refund `amountPaise` across an order's captured payments (oldest first). */
  async refundOrderAmount(orderId, amountPaise, reason, actorId = null) {
    let remaining = amountPaise;
    for (const p of await paymentModel.capturedForOrder(orderId)) {
      if (remaining <= 0) break;
      remaining -= await this.refund(p.id, remaining, reason, actorId);
    }
    return amountPaise - remaining;
  },

  async refundAllForOrder(orderId, reason, actorId = null) {
    let total = 0;
    for (const p of await paymentModel.capturedForOrder(orderId))
      total += await this.refund(p.id, p.amountPaise - p.refundedPaise, reason, actorId);
    return total;
  },

  /**
   * Razorpay webhook. Raw body signature check, replay protection (event id stored once,
   * stale events rejected) and idempotent handlers.
   */
  async handleWebhook(rawBody, signature, eventIdHeader) {
    if (!gateway.verifyWebhookSignature(rawBody, signature))
      throw ApiError.unauthenticated('Invalid signature');
    const event = JSON.parse(rawBody.toString('utf8'));
    const eventId =
      eventIdHeader ||
      `${event.event}:${event.payload?.payment?.entity?.id ?? event.payload?.refund?.entity?.id ?? event.created_at}`;
    if (event.created_at && Date.now() / 1000 - event.created_at > WEBHOOK_MAX_AGE_SEC)
      return { ignored: 'stale' };

    const recorded = await webhookEventModel.record({
      id: eventId,
      provider: gateway.name,
      type: event.event,
      payload: event,
    });
    if (!recorded) {
      const prev = await webhookEventModel.findById(eventId);
      if (prev?.processedAt) return { duplicate: true };
    }
    try {
      const pay = event.payload?.payment?.entity;
      switch (event.event) {
        case 'payment.captured':
        case 'order.paid':
          if (pay)
            await this.handleCaptured({
              providerOrderId: pay.order_id,
              providerPaymentId: pay.id,
              amountPaise: pay.amount,
              method: pay.method,
            });
          break;
        case 'payment.failed':
          if (pay)
            await this.handleFailed({
              providerOrderId: pay.order_id,
              providerPaymentId: pay.id,
              reason: pay.error_description,
            });
          break;
        case 'refund.processed':
        case 'refund.failed': {
          const r = event.payload?.refund?.entity;
          if (r) {
            const { db } = await import('#src/models/db.js');
            await db.refund.updateMany({
              where: { providerRefundId: r.id },
              data: { status: event.event === 'refund.processed' ? 'PROCESSED' : 'FAILED' },
            });
          }
          break;
        }
        default:
          break;
      }
      await webhookEventModel.markProcessed(eventId);
      return { ok: true };
    } catch (err) {
      await webhookEventModel.markProcessed(eventId, String(err.message).slice(0, 500));
      throw err; // 5xx so the gateway retries
    }
  },

  /** Development-only checkout simulator for the mock gateway. */
  async mockComplete(user, { providerOrderId, fail }) {
    if (isProd || gateway.name !== 'mock') throw ApiError.notFound();
    const payment = await paymentModel.findByProviderOrderId(providerOrderId);
    if (!payment) throw ApiError.notFound('Payment not found');
    const remote = gateway.simulatePayment(providerOrderId, { fail });
    if (!remote) throw ApiError.badRequest('Mock order expired (server restarted). Retry payment.');
    return this.verifyCheckout(user, {
      providerOrderId,
      providerPaymentId: remote.id,
      signature: 'mock',
    });
  },

  /** Route: transfer vendor shares on hold for a fully online order (job). */
  async createOrderTransfers(orderId) {
    const order = await (
      await import('#src/models/db.js')
    ).db.order.findUnique({
      where: { id: orderId },
      include: {
        items: { include: { vendor: { select: { id: true, razorpayLinkedAccountId: true } } } },
        payments: true,
      },
    });
    if (!order || order.paymentMethod !== 'ONLINE' || order.status === 'CANCELLED') return;
    const payment = order.payments.find((p) => p.status === 'CAPTURED' && p.purpose === 'ORDER');
    if (!payment?.providerPaymentId) return;
    const byVendor = new Map();
    for (const i of order.items) {
      if (i.razorpayTransferId || !i.vendor.razorpayLinkedAccountId || i.status === 'CANCELLED')
        continue;
      const g = byVendor.get(i.vendorId) ?? {
        account: i.vendor.razorpayLinkedAccountId,
        amount: 0,
        items: [],
      };
      g.amount += i.vendorPayablePaise;
      g.items.push(i.id);
      byVendor.set(i.vendorId, g);
    }
    if (!byVendor.size) return;
    const groups = [...byVendor.values()];
    const created = await gateway.createTransfers(
      payment.providerPaymentId,
      groups.map((g) => ({
        account: g.account,
        amountPaise: g.amount,
        onHold: true,
        notes: { orderId },
      })),
    );
    const { db } = await import('#src/models/db.js');
    for (const [idx, g] of groups.entries()) {
      await db.orderItem.updateMany({
        where: { id: { in: g.items } },
        data: { razorpayTransferId: created[idx]?.id ?? null },
      });
    }
  },
};
