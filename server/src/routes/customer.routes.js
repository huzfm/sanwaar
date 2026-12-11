import { Router } from 'express';
import { customerController as c } from '#src/controllers/customer.controller.js';
import { authenticate } from '#src/middlewares/auth.js';
import { requirePermission } from '#src/middlewares/rbac.js';
import { validate } from '#src/middlewares/validate.js';
import { idempotent } from '#src/middlewares/idempotency.js';
import { limiters } from '#src/middlewares/rateLimit.js';
import { P } from '#src/config/permissions.js';
import { env } from '#src/config/env.js';
import { commerceSchemas as s } from '#src/validators/commerce.validator.js';

/** Signed-in customer routes (WEB audience). Ownership is enforced in every service call. */
const router = Router();
router.use(
  [
    '/addresses',
    '/cart',
    '/orders',
    '/payments',
    '/artist-bookings',
    '/reviews',
    '/wishlist',
    '/notifications',
    '/support/mine',
  ],
  authenticate('WEB'),
);

const addr = requirePermission(P.ADDRESS_MANAGE_OWN);
router.get('/addresses', addr, c.addresses);
router.post('/addresses', addr, limiters.write, validate(s.createAddress), c.createAddress);
router.patch('/addresses/:id', addr, validate(s.updateAddress), c.updateAddress);
router.delete('/addresses/:id', addr, validate(s.idParam), c.deleteAddress);

const cart = requirePermission(P.CART_MANAGE_OWN);
router.get('/cart', cart, c.cart);
router.post('/cart/items', cart, limiters.write, validate(s.addToCart), c.addToCart);
router.delete('/cart/items/:id', cart, validate(s.idParam), c.removeFromCart);

router.post(
  '/orders',
  requirePermission(P.ORDER_CREATE),
  limiters.checkout,
  validate(s.checkout),
  idempotent('order.create'),
  c.checkout,
);
router.get('/orders', requirePermission(P.ORDER_READ_OWN), validate(s.page), c.orders);
router.get('/orders/:id', requirePermission(P.ORDER_READ_OWN), validate(s.idParam), c.order);
router.get(
  '/orders/:id/invoice',
  requirePermission(P.ORDER_READ_OWN),
  validate(s.idParam),
  c.invoice,
);
router.post(
  '/orders/:id/cancel',
  requirePermission(P.ORDER_CREATE),
  limiters.write,
  validate(s.cancelOrder),
  c.cancelOrder,
);
router.post(
  '/orders/:id/pay',
  requirePermission(P.ORDER_CREATE),
  limiters.checkout,
  validate(s.idParam),
  c.payOrder,
);
router.post(
  '/orders/:id/items/:itemId/return',
  requirePermission(P.ORDER_CREATE),
  limiters.write,
  validate(s.returnRequest),
  c.requestReturn,
);
router.post(
  '/orders/:id/items/:itemId/deposit-refund-upi',
  requirePermission(P.ORDER_READ_OWN),
  limiters.write,
  validate(s.refundUpi),
  c.depositRefundUpi,
);

router.post(
  '/payments/verify',
  requirePermission(P.ORDER_CREATE),
  limiters.checkout,
  validate(s.verifyPayment),
  c.verifyPayment,
);
if (env.PAYMENTS_PROVIDER === 'mock' && env.NODE_ENV !== 'production') {
  router.post('/payments/mock/complete', limiters.checkout, validate(s.mockPayment), c.mockPayment);
}

const book = requirePermission(P.ARTIST_BOOKING_CREATE);
router.post(
  '/artist-bookings',
  book,
  limiters.booking,
  validate(s.booking),
  idempotent('artist_booking.create'),
  c.book,
);
router.get('/artist-bookings', book, validate(s.page), c.bookings);
router.get('/artist-bookings/:id', book, validate(s.idParam), c.booking);
router.post(
  '/artist-bookings/:id/cancel',
  book,
  limiters.write,
  validate(s.cancelOrder),
  c.cancelBooking,
);
router.post('/artist-bookings/:id/pay', book, limiters.booking, validate(s.idParam), c.payBooking);

router.post(
  '/reviews',
  requirePermission(P.REVIEW_WRITE_OWN),
  limiters.write,
  validate(s.review),
  c.review,
);
router.get('/wishlist', c.wishlist);
router.get('/wishlist/ids', c.wishlistIds);
router.put('/wishlist/:productId', limiters.write, validate(s.productParam), c.wishlistAdd);
router.delete('/wishlist/:productId', validate(s.productParam), c.wishlistRemove);
router.get('/notifications', validate(s.page), c.notifications);
router.post('/notifications/read', validate(s.markRead), c.markRead);
router.get('/support/mine', c.myTickets);

export default router;
