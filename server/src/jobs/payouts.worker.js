import { paymentService } from '#src/services/payment.service.js';
import { payoutService } from '#src/services/payout.service.js';

/** Razorpay Route transfers: create on hold after payment, release when eligible. */
export async function processPayoutJob(job) {
  if (job.name === 'create-transfers') return paymentService.createOrderTransfers(job.data.orderId);
  if (job.name === 'release-transfers')
    return payoutService.releaseTransfersForItems(job.data.orderItemIds);
  return null;
}
