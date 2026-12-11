import { createHmac } from 'node:crypto';
import { env } from '#src/config/env.js';
import { httpJson } from '#src/utils/http.js';
import { safeEqual } from '#src/utils/crypto.js';

/** Razorpay Orders + Payments + Refunds + Route (transfers) over the REST API. */
export function createRazorpayGateway() {
  const base = 'https://api.razorpay.com/v1';
  const auth = `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`;
  const call = (method, path, body) =>
    httpJson(`${base}${path}`, {
      method,
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });

  return {
    name: 'razorpay',
    keyId: env.RAZORPAY_KEY_ID,
    async createOrder({ amountPaise, receipt, notes }) {
      const o = await call('POST', '/orders', {
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes,
        payment_capture: 1,
      });
      return { id: o.id, amount: o.amount };
    },
    fetchPayment: (id) => call('GET', `/payments/${encodeURIComponent(id)}`),
    async fetchOrderPayments(orderId) {
      const r = await call('GET', `/orders/${encodeURIComponent(orderId)}/payments`);
      return r.items ?? [];
    },
    async refund(paymentId, amountPaise, notes) {
      const r = await call('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, {
        amount: amountPaise,
        speed: 'normal',
        notes,
      });
      return { id: r.id, status: r.status };
    },
    async createTransfers(paymentId, transfers) {
      const r = await call('POST', `/payments/${encodeURIComponent(paymentId)}/transfers`, {
        transfers: transfers.map((t) => ({
          account: t.account,
          amount: t.amountPaise,
          currency: 'INR',
          on_hold: t.onHold ? 1 : 0,
          notes: t.notes,
        })),
      });
      return (r.items ?? []).map((t) => ({ id: t.id, account: t.recipient }));
    },
    async releaseTransfer(transferId) {
      await call('PATCH', `/transfers/${encodeURIComponent(transferId)}`, { on_hold: 0 });
    },
    async reverseTransfer(transferId, amountPaise) {
      await call(
        'POST',
        `/transfers/${encodeURIComponent(transferId)}/reversals`,
        amountPaise ? { amount: amountPaise } : {},
      );
    },
    verifyCheckoutSignature({ orderId, paymentId, signature }) {
      const expected = createHmac('sha256', env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');
      return safeEqual(expected, String(signature));
    },
    verifyWebhookSignature(rawBody, signature) {
      const expected = createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
        .update(rawBody)
        .digest('hex');
      return safeEqual(expected, String(signature ?? ''));
    },
  };
}
