import { staffService } from '#src/services/staff.service.js';
import { vendorService } from '#src/services/vendor.service.js';
import {
  productService,
  productReviewService,
  REVIEW_CHECKLIST,
} from '#src/services/product.service.js';
import { categoryService } from '#src/services/category.service.js';
import { cityService } from '#src/services/city.service.js';
import { orderService } from '#src/services/order.service.js';
import { qcService } from '#src/services/qc.service.js';
import { deliveryService } from '#src/services/delivery.service.js';
import { codService } from '#src/services/cod.service.js';
import { depositService } from '#src/services/deposit.service.js';
import { payoutService } from '#src/services/payout.service.js';
import { artistService } from '#src/services/artist.service.js';
import { artistBookingService } from '#src/services/artistBooking.service.js';
import { riskService } from '#src/services/risk.service.js';
import { reviewService } from '#src/services/review.service.js';
import { supportService } from '#src/services/support.service.js';
import { settingsService } from '#src/services/settings.service.js';
import { auditService } from '#src/services/audit.service.js';
import { reportService } from '#src/services/report.service.js';
import { privacyService } from '#src/services/privacy.service.js';
import { ledgerService } from '#src/services/ledger.service.js';
import { notificationService } from '#src/services/notification.service.js';
import { orderModel } from '#src/models/order.model.js';
import { userModel } from '#src/models/user.model.js';
import { serializeCustomerAdmin, serializeStaff } from '#src/serializers/user.serializer.js';
import {
  serializeDepositAdmin,
  serializeOrderAdmin,
  serializeOrderAdminRow,
  serializeProductAdmin,
  serializeVendorAdmin,
} from '#src/serializers/admin.serializer.js';
import { serializeTask } from '#src/serializers/delivery.serializer.js';
import { serializePayout } from '#src/serializers/vendor.serializer.js';
import { ApiError } from '#src/utils/ApiError.js';
import { ctx, ok, okPage, page, p, q } from './helpers.js';

const search = (text, fields) =>
  text ? { OR: fields.map((f) => ({ [f]: { contains: text, mode: 'insensitive' } })) } : {};

export const adminController = {
  dashboard: async (_req, res) => ok(res, await reportService.dashboard()),

  // ── staff ──
  staff: async (req, res) =>
    okPage(
      res,
      req,
      await staffService.list(req.user, { ...q(req), ...page(req) }),
      serializeStaff,
    ),
  roles: async (req, res) => ok(res, staffService.manageableRoles(req.user.role)),
  createStaff: async (req, res) => {
    const r = await staffService.create(req.user, req.body, ctx(req));
    ok(res, { user: serializeStaff(r.user), temporaryPassword: r.temporaryPassword }, 201);
  },
  updateStaff: async (req, res) =>
    ok(res, serializeStaff(await staffService.update(req.user, p(req).id, req.body, ctx(req)))),
  resetStaffPassword: async (req, res) =>
    ok(res, await staffService.resetPassword(req.user, p(req).id, ctx(req))),
  resetStaffTotp: async (req, res) => {
    await staffService.resetTotp(req.user, p(req).id, ctx(req));
    ok(res, { reset: true });
  },
  executives: async (_req, res) => {
    const [rows] = await userModel.list({
      where: { role: 'DELIVERY_EXECUTIVE', status: 'ACTIVE' },
      skip: 0,
      take: 200,
    });
    ok(
      res,
      rows.map((u) => ({
        id: u.id,
        name: [u.firstName, u.lastName].filter(Boolean).join(' '),
        phone: u.phone,
      })),
    );
  },

  // ── vendors ──
  vendors: async (req, res) => {
    const { status, q: text } = q(req);
    okPage(
      res,
      req,
      await vendorService.list({
        where: {
          ...(status ? { status } : {}),
          ...search(text, ['businessName', 'vendorCode', 'contactName', 'email']),
        },
        ...page(req),
      }),
      serializeVendorAdmin,
    );
  },
  vendor: async (req, res) => {
    const v = await vendorService.getAdmin(p(req).id);
    ok(res, { ...serializeVendorAdmin(v), kyc: await vendorService.kycSummary(v.id) });
  },
  vendorStatus: async (req, res) =>
    ok(res, serializeVendorAdmin(await vendorService.setStatus(p(req).id, req.body, ctx(req)))),
  updateVendor: async (req, res) =>
    ok(res, serializeVendorAdmin(await vendorService.updateAdmin(p(req).id, req.body, ctx(req)))),
  revealKyc: async (req, res) => ok(res, await vendorService.revealKyc(p(req).id, ctx(req))),
  reviewKyc: async (req, res) =>
    ok(res, await vendorService.reviewKyc(p(req).id, req.body, ctx(req))),
  vendorStatement: async (req, res) => {
    const s = await payoutService.vendorStatement(p(req).id);
    ok(res, {
      totalPaise: s.totalPaise,
      lines: s.lines.map((l) => ({
        kind: l.kind,
        itemId: l.item.id,
        orderNumber: l.item.order?.orderNumber,
        title: l.item.titleSnapshot,
        amountPaise: l.amountPaise,
      })),
    });
  },
  createVendorPayout: async (req, res) =>
    ok(res, serializePayout(await payoutService.createVendorPayout(p(req).id, ctx(req))), 201),

  // ── products / approval ──
  products: async (req, res) => {
    const { status, q: text, vendorId } = q(req);
    okPage(
      res,
      req,
      await productService.listAdmin({
        where: {
          ...(status ? { status } : {}),
          ...(vendorId ? { vendorId } : {}),
          ...search(text, ['title']),
        },
        orderBy: status === 'PENDING_REVIEW' ? { submittedAt: 'asc' } : { updatedAt: 'desc' },
        ...page(req),
      }),
      serializeProductAdmin,
    );
  },
  product: async (req, res) =>
    ok(res, serializeProductAdmin(await productService.getAdmin(p(req).id))),
  checklist: (_req, res) => ok(res, REVIEW_CHECKLIST),
  decide: async (req, res) => {
    const product = await productReviewService.decide(
      p(req).id,
      req.body,
      ctx(req),
      async (prod, status, reason) => {
        const v = await vendorService.getAdmin(prod.vendor.id);
        await notificationService.notify({
          userId: v.userId,
          template: 'PRODUCT_REVIEWED',
          data: { title: prod.title, status, reason },
          channels: ['IN_APP'],
        });
      },
    );
    ok(res, serializeProductAdmin(product));
  },
  suspendProduct: async (req, res) =>
    ok(
      res,
      serializeProductAdmin(
        await productReviewService.setSuspended(p(req).id, true, req.body.reason, ctx(req)),
      ),
    ),
  unsuspendProduct: async (req, res) =>
    ok(
      res,
      serializeProductAdmin(
        await productReviewService.setSuspended(p(req).id, false, null, ctx(req)),
      ),
    ),

  // ── categories / cities ──
  categories: async (_req, res) => ok(res, await categoryService.listAll()),
  createCategory: async (req, res) => ok(res, await categoryService.create(req.body), 201),
  updateCategory: async (req, res) => ok(res, await categoryService.update(p(req).id, req.body)),
  cities: async (_req, res) => ok(res, await cityService.listAll()),
  createCity: async (req, res) => ok(res, await cityService.create(req.body, ctx(req)), 201),
  updateCity: async (req, res) => ok(res, await cityService.update(p(req).id, req.body, ctx(req))),
  areas: async (req, res) => ok(res, await cityService.listAreas(p(req).id)),
  upsertAreas: async (req, res) =>
    ok(res, await cityService.upsertAreas(p(req).id, req.body.areas, ctx(req))),
  updateArea: async (req, res) =>
    ok(res, await cityService.updateArea(p(req).id, req.body, ctx(req))),
  removeArea: async (req, res) => {
    await cityService.removeArea(p(req).id, ctx(req));
    ok(res, { removed: true });
  },

  // ── orders & operations ──
  orders: async (req, res) => {
    const { status, q: text, itemStatus } = q(req);
    const where = {
      ...(status ? { status } : { status: { not: 'PENDING_PAYMENT' } }),
      ...(itemStatus ? { items: { some: { status: itemStatus } } } : {}),
      ...(text
        ? {
            OR: [
              { orderNumber: { contains: text, mode: 'insensitive' } },
              { customer: { phone: { contains: text } } },
            ],
          }
        : {}),
    };
    okPage(res, req, await orderModel.listAdmin({ where, ...page(req) }), serializeOrderAdminRow);
  },
  order: async (req, res) => {
    const o = await orderModel.findAdmin(p(req).id);
    if (!o) throw ApiError.notFound('Order not found');
    ok(res, serializeOrderAdmin(o));
  },
  cancelOrder: async (req, res) => {
    await orderService.cancel(
      p(req).id,
      { actor: 'OPS', actorId: req.user.id, reason: req.body.reason },
      ctx(req),
    );
    ok(res, serializeOrderAdmin(await orderModel.findAdmin(p(req).id)));
  },
  rescheduleDelivery: async (req, res) =>
    ok(
      res,
      serializeTask(
        await deliveryService.getAdmin((await deliveryService.reschedule(p(req).id, ctx(req))).id),
      ),
    ),
  qcOutbound: async (req, res) => {
    await qcService.outbound(p(req).itemId, req.body, ctx(req));
    ok(res, { done: true });
  },
  qcReturn: async (req, res) => {
    await qcService.returned(p(req).itemId, req.body, ctx(req));
    ok(res, { done: true });
  },
  qcHistory: async (req, res) => ok(res, await qcService.photoUrls(p(req).itemId)),
  resolveDispute: async (req, res) => {
    await qcService.resolveDispute(p(req).itemId, req.body, ctx(req));
    ok(res, { done: true });
  },
  decideReturn: async (req, res) => {
    await qcService.decideReturn(p(req).itemId, req.body, ctx(req));
    ok(res, { done: true });
  },

  tasks: async (req, res) => {
    const { status, type, assigneeId } = q(req);
    okPage(
      res,
      req,
      await deliveryService.list({
        where: {
          ...(status ? { status } : {}),
          ...(type ? { type } : {}),
          ...(assigneeId ? { assigneeId } : {}),
        },
        ...page(req),
      }),
      serializeTask,
    );
  },
  task: async (req, res) => ok(res, serializeTask(await deliveryService.getAdmin(p(req).id))),
  assignTask: async (req, res) =>
    ok(res, serializeTask(await deliveryService.assign(p(req).id, req.body, ctx(req)))),
  cancelTask: async (req, res) => {
    await deliveryService.cancelTask(p(req).id, ctx(req));
    ok(res, { cancelled: true });
  },
  taskProof: async (req, res) => ok(res, await deliveryService.proofUrls(p(req).id)),

  codDeposits: async (req, res) =>
    okPage(
      res,
      req,
      await codService.listDeposits({
        where: q(req).status ? { status: q(req).status } : {},
        ...page(req),
      }),
    ),
  codDeposit: async (req, res) => ok(res, await codService.getDeposit(p(req).id)),
  reconcile: async (req, res) => ok(res, await codService.reconcile(p(req).id, req.body, ctx(req))),
  resolveCod: async (req, res) =>
    ok(res, await codService.resolveDiscrepancy(p(req).id, req.body, ctx(req))),
  codOutstanding: async (_req, res) => ok(res, await codService.outstanding()),

  deposits: async (req, res) =>
    okPage(
      res,
      req,
      await depositService.list({
        where: q(req).status ? { status: q(req).status } : {},
        ...page(req),
      }),
      serializeDepositAdmin,
    ),
  deposit: async (req, res) => ok(res, await depositService.get(p(req).id)),
  manualRefund: async (req, res) =>
    ok(res, await depositService.markManualRefund(p(req).id, req.body, ctx(req))),
  overrideDeposit: async (req, res) =>
    ok(res, await depositService.override(p(req).id, req.body, ctx(req))),

  payouts: async (req, res) =>
    okPage(
      res,
      req,
      await payoutService.list({
        where: {
          ...(q(req).status ? { status: q(req).status } : {}),
          ...(q(req).payeeType ? { payeeType: q(req).payeeType } : {}),
        },
        ...page(req),
      }),
      serializePayout,
    ),
  payout: async (req, res) => ok(res, serializePayout(await payoutService.get(p(req).id))),
  payoutStatus: async (req, res) =>
    ok(res, serializePayout(await payoutService.setStatus(p(req).id, req.body, ctx(req)))),

  // ── artists ──
  artists: async (req, res) =>
    okPage(
      res,
      req,
      await artistService.listAdmin({ where: search(q(req).q, ['displayName']), ...page(req) }),
    ),
  artist: async (req, res) => ok(res, await artistService.getAdmin(p(req).id)),
  createArtist: async (req, res) =>
    ok(res, await artistService.create(req.user, req.body, ctx(req)), 201),
  updateArtist: async (req, res) =>
    ok(res, await artistService.updateAdmin(p(req).id, req.body, ctx(req))),
  addService: async (req, res) =>
    ok(res, await artistService.addService(p(req).id, req.body, ctx(req)), 201),
  updateService: async (req, res) =>
    ok(res, await artistService.updateService(p(req).id, p(req).serviceId, req.body, ctx(req))),
  artistAvailability: async (req, res) =>
    ok(res, await artistService.setAvailability(null, p(req).id, req.body.availability)),
  artistStatement: async (req, res) => ok(res, await payoutService.artistStatement(p(req).id)),
  createArtistPayout: async (req, res) =>
    ok(res, serializePayout(await payoutService.createArtistPayout(p(req).id, ctx(req))), 201),
  bookings: async (req, res) =>
    okPage(
      res,
      req,
      await artistBookingService.listAdmin({
        where: {
          ...(q(req).status ? { status: q(req).status } : {}),
          ...(q(req).artistId ? { artistId: q(req).artistId } : {}),
        },
        ...page(req),
      }),
    ),
  cancelBooking: async (req, res) =>
    ok(
      res,
      await artistBookingService.cancel(
        p(req).id,
        { actor: 'OPS', actorId: req.user.id, reason: req.body.reason },
        ctx(req),
      ),
    ),
  finishBooking: async (req, res) =>
    ok(res, await artistBookingService.finish(p(req).id, req.body, ctx(req))),

  // ── customers / risk / reviews / support ──
  customers: async (req, res) =>
    okPage(
      res,
      req,
      await userModel.list({
        where: {
          role: 'CUSTOMER',
          ...search(q(req).q, ['firstName', 'lastName', 'email', 'phone']),
        },
        ...page(req),
      }),
      serializeCustomerAdmin,
    ),
  codBlock: async (req, res) => {
    await riskService.setCodBlocked(p(req).id, req.body.blocked, ctx(req));
    ok(res, { codBlocked: req.body.blocked });
  },
  riskFlags: async (req, res) =>
    okPage(
      res,
      req,
      await riskService.list({ where: q(req).open ? { resolvedAt: null } : {}, ...page(req) }),
    ),
  resolveRisk: async (req, res) => ok(res, await riskService.resolve(p(req).id, ctx(req))),
  reviews: async (req, res) =>
    okPage(
      res,
      req,
      await reviewService.listAdmin({
        where: q(req).status ? { status: q(req).status } : {},
        ...page(req),
      }),
    ),
  moderate: async (req, res) => {
    await reviewService.moderate(p(req).id, req.body.status, ctx(req));
    ok(res, { ok: true });
  },
  tickets: async (req, res) =>
    okPage(
      res,
      req,
      await supportService.list({
        where: q(req).status ? { status: q(req).status } : {},
        ...page(req),
      }),
    ),
  updateTicket: async (req, res) => ok(res, await supportService.update(p(req).id, req.body)),

  // ── settings / audit / reports / privacy ──
  settings: async (_req, res) => ok(res, await settingsService.getAll()),
  updateSetting: async (req, res) =>
    ok(
      res,
      await settingsService.update(
        p(req).key,
        req.body.value,
        { actorId: req.user.id, actorRole: req.user.role },
        ctx(req),
      ),
    ),
  audit: async (req, res) => {
    const { action, entityType, entityId, actorId } = q(req);
    const [rows, total] = await auditService.list({
      where: {
        ...(action ? { action: { startsWith: action } } : {}),
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
        ...(actorId ? { actorId } : {}),
      },
      ...page(req),
    });
    okPage(res, req, [rows.map((r) => ({ ...r, id: String(r.id) })), total]);
  },
  ledger: async (req, res) => {
    const [rows, total] = await ledgerService.list({
      where: {
        ...(q(req).account ? { account: q(req).account } : {}),
        ...(q(req).orderId ? { orderId: q(req).orderId } : {}),
      },
      ...page(req),
    });
    okPage(res, req, [rows.map((r) => ({ ...r, id: String(r.id) })), total]);
  },
  ledgerBalances: async (_req, res) => ok(res, await reportService.ledgerBalances()),
  exportOrders: async (req, res) => {
    const csv = await reportService.exportOrders(q(req), ctx(req));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="orders-${q(req).from}-${q(req).to}.csv"`,
    );
    res.send(csv);
  },
  dataRequests: async (req, res) =>
    okPage(
      res,
      req,
      await privacyService.list({
        where: q(req).status ? { status: q(req).status } : {},
        ...page(req),
      }),
    ),
  decideDataRequest: async (req, res) => {
    await privacyService.decide(p(req).id, req.body, ctx(req));
    ok(res, { ok: true });
  },
};
