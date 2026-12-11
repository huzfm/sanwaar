import { addressService } from '#src/services/address.service.js';
import { cartService } from '#src/services/cart.service.js';
import { orderService } from '#src/services/order.service.js';
import { paymentService } from '#src/services/payment.service.js';
import { artistBookingService } from '#src/services/artistBooking.service.js';
import { reviewService, wishlistService } from '#src/services/review.service.js';
import { notificationService } from '#src/services/notification.service.js';
import { supportService } from '#src/services/support.service.js';
import { depositService } from '#src/services/deposit.service.js';
import { invoiceService } from '#src/services/invoice.service.js';
import {
  serializeAddress,
  serializeBookingCustomer,
  serializeCartItem,
  serializeNotification,
  serializeOrderCustomer,
  serializePaymentIntent,
  serializeTicket,
} from '#src/serializers/customer.serializer.js';
import { assertNoVendorFields, serializeProductCard } from '#src/serializers/public.serializer.js';
import { pageMeta } from '#src/utils/pagination.js';
import { sendSuccess } from '#src/utils/response.js';
import { ctx, ok, page, p, q } from './helpers.js';

const safe = (res, data, status = 200, meta) =>
  sendSuccess(res, assertNoVendorFields(data), status, meta);
const cartView = ({ lines, totals }) => ({
  items: lines.map((l) => serializeCartItem(l.item, l.pricing)),
  totals,
});

export const customerController = {
  // addresses
  addresses: async (req, res) =>
    ok(res, (await addressService.list(req.user.id)).map(serializeAddress)),
  createAddress: async (req, res) =>
    ok(res, serializeAddress(await addressService.create(req.user.id, req.body)), 201),
  updateAddress: async (req, res) =>
    ok(res, serializeAddress(await addressService.update(req.user.id, p(req).id, req.body))),
  deleteAddress: async (req, res) => {
    await addressService.remove(req.user.id, p(req).id);
    ok(res, { deleted: true });
  },

  // cart
  cart: async (req, res) => safe(res, cartView(await cartService.get(req.user.id))),
  addToCart: async (req, res) =>
    safe(res, cartView(await cartService.add(req.user.id, req.body)), 201),
  removeFromCart: async (req, res) =>
    safe(res, cartView(await cartService.remove(req.user.id, p(req).id))),

  // orders
  checkout: async (req, res) => {
    const r = await orderService.checkout(req.user, req.body, req.idempotencyKey, ctx(req));
    safe(
      res,
      { order: serializeOrderCustomer(r.order), payment: serializePaymentIntent(r.payment) },
      201,
    );
  },
  orders: async (req, res) => {
    const [rows, total] = await orderService.listForCustomer(req.user.id, page(req));
    safe(res, rows.map(serializeOrderCustomer), 200, pageMeta(q(req), total));
  },
  order: async (req, res) =>
    safe(res, serializeOrderCustomer(await orderService.getForCustomer(req.user.id, p(req).id))),
  cancelOrder: async (req, res) => {
    await orderService.cancel(
      p(req).id,
      {
        actor: 'CUSTOMER',
        actorId: req.user.id,
        reason: req.body.reason ?? 'Cancelled by customer',
        customerId: req.user.id,
      },
      ctx(req),
    );
    safe(res, serializeOrderCustomer(await orderService.getForCustomer(req.user.id, p(req).id)));
  },
  payOrder: async (req, res) =>
    ok(res, serializePaymentIntent(await orderService.retryPayment(req.user.id, p(req).id))),
  invoice: async (req, res) => safe(res, await invoiceService.forCustomer(req.user.id, p(req).id)),
  requestReturn: async (req, res) => {
    await orderService.requestReturn(req.user.id, p(req).itemId, req.body.reason, ctx(req));
    safe(res, serializeOrderCustomer(await orderService.getForCustomer(req.user.id, p(req).id)));
  },
  depositRefundUpi: async (req, res) => {
    await depositService.setRefundUpi(req.user.id, p(req).itemId, req.body.upiId);
    ok(res, { saved: true });
  },

  // payments
  verifyPayment: async (req, res) =>
    ok(res, await paymentService.verifyCheckout(req.user, req.body)),
  mockPayment: async (req, res) => ok(res, await paymentService.mockComplete(req.user, req.body)),

  // artist bookings
  book: async (req, res) => {
    const r = await artistBookingService.create(req.user, req.body, req.idempotencyKey, ctx(req));
    ok(
      res,
      { booking: serializeBookingCustomer(r.booking), payment: serializePaymentIntent(r.payment) },
      201,
    );
  },
  bookings: async (req, res) => {
    const [rows, total] = await artistBookingService.listForCustomer(req.user.id, page(req));
    sendSuccess(res, rows.map(serializeBookingCustomer), 200, pageMeta(q(req), total));
  },
  booking: async (req, res) =>
    ok(
      res,
      serializeBookingCustomer(await artistBookingService.getForCustomer(req.user.id, p(req).id)),
    ),
  cancelBooking: async (req, res) => {
    await artistBookingService.cancel(
      p(req).id,
      {
        actor: 'CUSTOMER',
        actorId: req.user.id,
        reason: req.body.reason ?? 'Cancelled by customer',
        customerId: req.user.id,
      },
      ctx(req),
    );
    ok(
      res,
      serializeBookingCustomer(await artistBookingService.getForCustomer(req.user.id, p(req).id)),
    );
  },
  payBooking: async (req, res) =>
    ok(
      res,
      serializePaymentIntent(await artistBookingService.retryPayment(req.user.id, p(req).id)),
    ),

  // reviews / wishlist
  review: async (req, res) => {
    const r = req.body.orderItemId
      ? await reviewService.reviewOrderItem(req.user.id, req.body)
      : await reviewService.reviewBooking(req.user.id, req.body);
    ok(res, { id: r.id, rating: r.rating }, 201);
  },
  wishlist: async (req, res) =>
    safe(
      res,
      (await wishlistService.list(req.user.id)).map((w) => serializeProductCard(w.product)),
    ),
  wishlistIds: async (req, res) => ok(res, await wishlistService.ids(req.user.id)),
  wishlistAdd: async (req, res) => {
    await wishlistService.add(req.user.id, p(req).productId);
    ok(res, { saved: true });
  },
  wishlistRemove: async (req, res) => {
    await wishlistService.remove(req.user.id, p(req).productId);
    ok(res, { removed: true });
  },

  // notifications
  notifications: async (req, res) => {
    const [rows, total, unread] = await notificationService.list(req.user.id, page(req));
    sendSuccess(res, rows.map(serializeNotification), 200, { ...pageMeta(q(req), total), unread });
  },
  markRead: async (req, res) => {
    await notificationService.markRead(req.user.id, req.body.ids);
    ok(res, { ok: true });
  },

  // support
  createTicket: async (req, res) =>
    ok(res, serializeTicket(await supportService.create(req.user ?? null, req.body)), 201),
  myTickets: async (req, res) =>
    ok(res, (await supportService.listMine(req.user.id)).map(serializeTicket)),
};
