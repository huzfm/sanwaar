import { Router } from 'express';
import { adminController as c } from '#src/controllers/admin.controller.js';
import { authenticate } from '#src/middlewares/auth.js';
import { requireAnyPermission, requirePermission as can } from '#src/middlewares/rbac.js';
import { validate as v } from '#src/middlewares/validate.js';
import { P } from '#src/config/permissions.js';
import { adminSchemas as s } from '#src/validators/admin.validator.js';
import { opsSchemas as o } from '#src/validators/ops.validator.js';

/** Staff back office. Every route names its permission explicitly (deny by default). */
const router = Router();
router.use(authenticate('ADMIN'));

router.get('/dashboard', can(P.REPORT_READ), c.dashboard);

// staff
const staffAny = requireAnyPermission(P.STAFF_MANAGE, P.STAFF_MANAGE_DELIVERY);
router.get('/staff', staffAny, v(s.staffList), c.staff);
router.get('/staff/roles', staffAny, c.roles);
router.post('/staff', staffAny, v(s.staffCreate), c.createStaff);
router.patch('/staff/:id', staffAny, v(s.staffUpdate), c.updateStaff);
router.post('/staff/:id/reset-password', staffAny, v(s.id), c.resetStaffPassword);
router.post('/staff/:id/reset-totp', can(P.STAFF_MANAGE), v(s.id), c.resetStaffTotp);
router.get('/executives', can(P.DELIVERY_TASK_ASSIGN), c.executives);

// vendors
router.get('/vendors', can(P.VENDOR_MANAGE), v(s.vendorList), c.vendors);
router.get('/vendors/:id', can(P.VENDOR_MANAGE), v(s.id), c.vendor);
router.patch('/vendors/:id', can(P.VENDOR_MANAGE), v(s.vendorUpdate), c.updateVendor);
router.post('/vendors/:id/status', can(P.VENDOR_MANAGE), v(s.vendorStatus), c.vendorStatus);
router.post('/vendors/:id/kyc/reveal', can(P.VENDOR_KYC_READ), v(s.id), c.revealKyc);
router.post('/vendors/:id/kyc/review', can(P.VENDOR_KYC_READ), v(s.kycReview), c.reviewKyc);
router.get('/vendors/:id/statement', can(P.PAYOUT_MANAGE), v(s.id), c.vendorStatement);
router.post('/vendors/:id/payouts', can(P.PAYOUT_MANAGE), v(s.id), c.createVendorPayout);

// products & approvals
router.get('/products', can(P.PRODUCT_REVIEW), v(s.productList), c.products);
router.get('/products/review-checklist', can(P.PRODUCT_REVIEW), c.checklist);
router.get('/products/:id', can(P.PRODUCT_REVIEW), v(s.id), c.product);
router.post('/products/:id/decision', can(P.PRODUCT_REVIEW), v(s.productDecision), c.decide);
router.post('/products/:id/suspend', can(P.VENDOR_MANAGE), v(s.productSuspend), c.suspendProduct);
router.post('/products/:id/unsuspend', can(P.VENDOR_MANAGE), v(s.id), c.unsuspendProduct);

// catalogue config
router.get('/categories', can(P.CITY_MANAGE), c.categories);
router.post('/categories', can(P.CITY_MANAGE), v(s.categoryCreate), c.createCategory);
router.patch('/categories/:id', can(P.CITY_MANAGE), v(s.categoryUpdate), c.updateCategory);
router.get('/cities', can(P.ORDER_READ_ALL), c.cities);
router.post('/cities', can(P.CITY_MANAGE), v(s.cityCreate), c.createCity);
router.patch('/cities/:id', can(P.CITY_MANAGE), v(s.cityUpdate), c.updateCity);
router.get('/cities/:id/areas', can(P.ORDER_READ_ALL), v(s.id), c.areas);
router.put('/cities/:id/areas', can(P.CITY_MANAGE), v(s.areasUpsert), c.upsertAreas);
router.patch('/areas/:id', can(P.CITY_MANAGE), v(s.areaUpdate), c.updateArea);
router.delete('/areas/:id', can(P.CITY_MANAGE), v(s.id), c.removeArea);

// orders, QC, disputes
router.get('/orders', can(P.ORDER_READ_ALL), v(s.orderList), c.orders);
router.get('/orders/:id', can(P.ORDER_READ_ALL), v(s.id), c.order);
router.post('/orders/:id/cancel', can(P.DISPUTE_RESOLVE), v(s.adminCancel), c.cancelOrder);
router.post(
  '/orders/:id/reschedule-delivery',
  can(P.DELIVERY_TASK_ASSIGN),
  v(s.id),
  c.rescheduleDelivery,
);
router.get('/order-items/:itemId/qc', can(P.ORDER_READ_ALL), v(o.itemParam), c.qcHistory);
router.post(
  '/order-items/:itemId/qc/outbound',
  can(P.DISPUTE_RESOLVE),
  v(o.qcOutbound),
  c.qcOutbound,
);
router.post('/order-items/:itemId/qc/return', can(P.DISPUTE_RESOLVE), v(o.qcReturn), c.qcReturn);
router.post(
  '/order-items/:itemId/dispute/resolve',
  can(P.DISPUTE_RESOLVE),
  v(o.resolveDispute),
  c.resolveDispute,
);
router.post(
  '/order-items/:itemId/return/decide',
  can(P.DISPUTE_RESOLVE),
  v(o.decideReturn),
  c.decideReturn,
);

// delivery tasks
router.get('/tasks', can(P.DELIVERY_TASK_ASSIGN), v(o.adminTasks), c.tasks);
router.get('/tasks/:id', can(P.DELIVERY_TASK_ASSIGN), v(o.taskId), c.task);
router.get('/tasks/:id/proof', can(P.DELIVERY_TASK_ASSIGN), v(o.taskId), c.taskProof);
router.post('/tasks/:id/assign', can(P.DELIVERY_TASK_ASSIGN), v(o.assign), c.assignTask);
router.post('/tasks/:id/cancel', can(P.DELIVERY_TASK_ASSIGN), v(o.taskId), c.cancelTask);

// COD cash ledger
router.get('/cod/deposits', can(P.COD_RECONCILE), v(o.codList), c.codDeposits);
router.get('/cod/deposits/:id', can(P.COD_RECONCILE), v(o.taskId), c.codDeposit);
router.post('/cod/deposits/:id/reconcile', can(P.COD_RECONCILE), v(o.reconcile), c.reconcile);
router.post('/cod/deposits/:id/resolve', can(P.COD_RECONCILE), v(o.resolveCod), c.resolveCod);
router.get('/cod/outstanding', can(P.COD_RECONCILE), c.codOutstanding);

// security deposits
router.get('/deposits', can(P.ORDER_READ_ALL), v(o.depositList), c.deposits);
router.get('/deposits/:id', can(P.ORDER_READ_ALL), v(o.taskId), c.deposit);
router.post('/deposits/:id/manual-refund', can(P.PAYOUT_MANAGE), v(o.manualRefund), c.manualRefund);
router.post(
  '/deposits/:id/override',
  can(P.DEPOSIT_OVERRIDE),
  v(o.depositOverride),
  c.overrideDeposit,
);

// payouts
router.get('/payouts', can(P.PAYOUT_MANAGE), v(o.payoutList), c.payouts);
router.get('/payouts/:id', can(P.PAYOUT_MANAGE), v(o.taskId), c.payout);
router.post('/payouts/:id/status', can(P.PAYOUT_MANAGE), v(o.payoutStatus), c.payoutStatus);

// artists & bookings
router.get('/artists', can(P.ARTIST_MANAGE), v(s.artistList), c.artists);
router.post('/artists', can(P.ARTIST_MANAGE), v(s.artistCreate), c.createArtist);
router.get('/artists/:id', can(P.ARTIST_MANAGE), v(s.id), c.artist);
router.patch('/artists/:id', can(P.ARTIST_MANAGE), v(s.artistUpdate), c.updateArtist);
router.post('/artists/:id/services', can(P.ARTIST_MANAGE), v(s.serviceCreate), c.addService);
router.patch(
  '/artists/:id/services/:serviceId',
  can(P.ARTIST_MANAGE),
  v(s.serviceUpdate),
  c.updateService,
);
router.put(
  '/artists/:id/availability',
  can(P.ARTIST_MANAGE),
  v(s.availabilityAdmin),
  c.artistAvailability,
);
router.get('/artists/:id/statement', can(P.PAYOUT_MANAGE), v(s.id), c.artistStatement);
router.post('/artists/:id/payouts', can(P.PAYOUT_MANAGE), v(s.id), c.createArtistPayout);
router.get('/artist-bookings', can(P.ORDER_READ_ALL), v(s.bookingList), c.bookings);
router.post(
  '/artist-bookings/:id/cancel',
  can(P.DISPUTE_RESOLVE),
  v(s.bookingCancel),
  c.cancelBooking,
);
router.post(
  '/artist-bookings/:id/finish',
  can(P.DISPUTE_RESOLVE),
  v(s.bookingFinish),
  c.finishBooking,
);

// customers, risk, reviews, support
router.get('/customers', can(P.CUSTOMER_MANAGE), v(s.customerList), c.customers);
router.post('/customers/:id/cod-block', can(P.CUSTOMER_MANAGE), v(s.codBlock), c.codBlock);
router.get('/risk-flags', can(P.CUSTOMER_MANAGE), v(s.riskList), c.riskFlags);
router.post('/risk-flags/:id/resolve', can(P.CUSTOMER_MANAGE), v(s.id), c.resolveRisk);
router.get('/reviews', can(P.PRODUCT_REVIEW), v(s.reviewList), c.reviews);
router.post('/reviews/:id/moderate', can(P.PRODUCT_REVIEW), v(s.moderate), c.moderate);
router.get('/support', can(P.SUPPORT_MANAGE), v(s.supportList), c.tickets);
router.patch('/support/:id', can(P.SUPPORT_MANAGE), v(s.supportUpdate), c.updateTicket);

// settings, audit, reports, privacy, ledger
router.get('/settings', can(P.SETTINGS_MANAGE), c.settings);
router.put('/settings/:key', can(P.SETTINGS_MANAGE), v(s.settingKey), c.updateSetting);
router.get('/audit', can(P.AUDIT_READ), v(s.auditList), c.audit);
router.get('/ledger', can(P.PAYOUT_MANAGE), v(s.ledgerList), c.ledger);
router.get('/ledger/balances', can(P.PAYOUT_MANAGE), c.ledgerBalances);
router.get('/exports/orders.csv', can(P.DATA_EXPORT), v(s.exportOrders), c.exportOrders);
router.get('/data-requests', can(P.DATA_EXPORT), v(s.dataRequests), c.dataRequests);
router.post('/data-requests/:id/decide', can(P.DATA_EXPORT), v(s.dataDecide), c.decideDataRequest);

export default router;
