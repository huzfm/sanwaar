import { randomBytes } from 'node:crypto';

/**
 * Development-only gateway (env validation forbids it in production). Orders and payments
 * live in memory; the dev-only `/payments/mock/:id/complete` endpoint simulates checkout.
 */
export function createMockGateway() {
  const id = (p) => `${p}_mock_${randomBytes(7).toString('hex')}`;
  /** @type {Map<string, { id: string, amount: number, payments: any[] }>} */
  const orders = new Map();
  /** @type {Map<string, any>} */
  const payments = new Map();

  return {
    name: 'mock',
    keyId: null,
    async createOrder({ amountPaise }) {
      const o = { id: id('order'), amount: amountPaise, payments: [] };
      orders.set(o.id, o);
      return { id: o.id, amount: o.amount };
    },
    /** Dev helper: create a captured (or failed) payment for an order. */
    simulatePayment(orderId, { fail = false } = {}) {
      const o = orders.get(orderId);
      if (!o) return null;
      const p = {
        id: id('pay'),
        order_id: orderId,
        amount: o.amount,
        status: fail ? 'failed' : 'captured',
        method: 'upi',
      };
      payments.set(p.id, p);
      o.payments.push(p);
      return p;
    },
    async fetchPayment(pid) {
      const p = payments.get(pid);
      if (!p) throw Object.assign(new Error('payment not found'), { status: 404 });
      return p;
    },
    async fetchOrderPayments(orderId) {
      return orders.get(orderId)?.payments ?? [];
    },
    async refund() {
      return { id: id('rfnd'), status: 'processed' };
    },
    async createTransfers(_paymentId, transfers) {
      return transfers.map((t) => ({ id: id('trf'), account: t.account }));
    },
    async releaseTransfer() {},
    async reverseTransfer() {},
    verifyCheckoutSignature: () => true,
    verifyWebhookSignature: () => false,
  };
}
