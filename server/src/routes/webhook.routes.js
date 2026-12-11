import { Router } from 'express';
import { paymentService } from '#src/services/payment.service.js';
import { rawJson } from '#src/middlewares/upload.js';
import { ok } from '#src/controllers/helpers.js';

/** Gateway webhooks: raw body (for signature verification), no CSRF/cookies. */
const router = Router();
router.post('/razorpay', rawJson, async (req, res) => {
  const result = await paymentService.handleWebhook(
    req.body,
    req.get('x-razorpay-signature'),
    req.get('x-razorpay-event-id'),
  );
  ok(res, result);
});
export default router;
