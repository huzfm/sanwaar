import { db } from './db.js';

export const paymentModel = {
  create: (data, c = db) => c.payment.create({ data }),
  findById: (id, c = db) => c.payment.findUnique({ where: { id } }),
  findByProviderOrderId: (providerOrderId, c = db) =>
    c.payment.findUnique({ where: { providerOrderId } }),
  findByProviderPaymentId: (providerPaymentId, c = db) =>
    c.payment.findUnique({ where: { providerPaymentId } }),
  update: (id, data, c = db) => c.payment.update({ where: { id }, data }),
  /** Only one transition from CREATED/AUTHORIZED -> CAPTURED wins (idempotent capture). */
  markCaptured: (id, data, c = db) =>
    c.payment.updateMany({
      where: { id, status: { in: ['CREATED', 'AUTHORIZED', 'FAILED'] } },
      data: { ...data, status: 'CAPTURED', capturedAt: new Date() },
    }),
  capturedForOrder: (orderId, c = db) =>
    c.payment.findMany({
      where: { orderId, status: { in: ['CAPTURED', 'PARTIALLY_REFUNDED'] } },
      orderBy: { createdAt: 'asc' },
    }),
  capturedForBooking: (artistBookingId, c = db) =>
    c.payment.findMany({
      where: { artistBookingId, status: { in: ['CAPTURED', 'PARTIALLY_REFUNDED'] } },
    }),
  countFailedSince: (customerId, since, c = db) =>
    c.payment.count({
      where: {
        status: 'FAILED',
        updatedAt: { gte: since },
        OR: [{ order: { customerId } }, { artistBooking: { customerId } }],
      },
    }),
};

export const refundModel = {
  create: (data, c = db) => c.refund.create({ data }),
  update: (id, data, c = db) => c.refund.update({ where: { id }, data }),
};

export const webhookEventModel = {
  /** Insert-if-absent; returns null when the event was already recorded (replay). */
  record: async (data, c = db) => {
    try {
      return await c.webhookEvent.create({ data });
    } catch (err) {
      if (err?.code === 'P2002') return null;
      throw err;
    }
  },
  findById: (id, c = db) => c.webhookEvent.findUnique({ where: { id } }),
  markProcessed: (id, error = null, c = db) =>
    c.webhookEvent.update({
      where: { id },
      data: { processedAt: error ? null : new Date(), error },
    }),
};
