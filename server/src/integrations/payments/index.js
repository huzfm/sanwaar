import { env } from '#src/config/env.js';
import { createMockGateway } from './mock.js';
import { createRazorpayGateway } from './razorpay.js';

/**
 * Payment gateway interface.
 * @typedef {{
 *   name: string,
 *   keyId: string | null,
 *   createOrder(input: { amountPaise: number, receipt: string, notes?: Record<string,string> }): Promise<{ id: string, amount: number }>,
 *   fetchPayment(paymentId: string): Promise<{ id: string, order_id: string, amount: number, status: string, method?: string, error_description?: string }>,
 *   fetchOrderPayments(orderId: string): Promise<Array<{ id: string, order_id: string, amount: number, status: string, method?: string }>>,
 *   refund(paymentId: string, amountPaise: number, notes?: Record<string,string>): Promise<{ id: string, status: string }>,
 *   createTransfers(paymentId: string, transfers: Array<{ account: string, amountPaise: number, onHold: boolean, notes?: Record<string,string> }>): Promise<Array<{ id: string, account: string }>>,
 *   releaseTransfer(transferId: string): Promise<void>,
 *   reverseTransfer(transferId: string, amountPaise?: number): Promise<void>,
 *   verifyCheckoutSignature(input: { orderId: string, paymentId: string, signature: string }): boolean,
 *   verifyWebhookSignature(rawBody: Buffer, signature: string): boolean,
 * }} PaymentGateway
 */

/** @type {PaymentGateway} */
export const gateway =
  env.PAYMENTS_PROVIDER === 'razorpay' ? createRazorpayGateway() : createMockGateway();
