'use client';

import { api } from './api';

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve(window.Razorpay);
    s.onerror = () =>
      reject(new Error('Could not load the payment window. Check your connection.'));
    document.body.appendChild(s);
  });
}

/**
 * Open the gateway for a server-created payment intent and verify the result on the server.
 * The amount always comes from the server; the client only relays the gateway response.
 * Resolves 'paid' | 'dismissed'. Throws on failure.
 * @param {{ provider: string, keyId?: string|null, providerOrderId: string, amountPaise: number }} intent
 * @param {{ description: string, prefill?: { name?: string, contact?: string, email?: string } }} opts
 */
export async function payIntent(intent, { description, prefill } = {}) {
  if (intent.provider === 'mock') {
    // Development gateway: the API simulates a successful capture.
    await api('/payments/mock/complete', {
      method: 'POST',
      body: { providerOrderId: intent.providerOrderId },
    });
    return 'paid';
  }
  const Razorpay = await loadRazorpay();
  return new Promise((resolve, reject) => {
    const rzp = new Razorpay({
      key: intent.keyId,
      order_id: intent.providerOrderId,
      amount: intent.amountPaise,
      currency: 'INR',
      name: 'Sanwaar',
      description,
      prefill,
      theme: { color: '#D6246E' },
      handler: async (resp) => {
        try {
          await api('/payments/verify', {
            method: 'POST',
            body: {
              providerOrderId: resp.razorpay_order_id,
              providerPaymentId: resp.razorpay_payment_id,
              signature: resp.razorpay_signature,
            },
          });
          resolve('paid');
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: () => resolve('dismissed') },
    });
    rzp.on('payment.failed', (r) => reject(new Error(r?.error?.description ?? 'Payment failed')));
    rzp.open();
  });
}
