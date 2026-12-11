import { db } from './db.js';

const customerInclude = {
  items: {
    include: { deposit: true, product: { select: { slug: true } } },
    orderBy: { createdAt: 'asc' },
  },
  payments: { orderBy: { createdAt: 'desc' } },
};

export const orderModel = {
  create: (data, c = db) => c.order.create({ data, include: { items: true } }),
  findById: (id, c = db) =>
    c.order.findUnique({ where: { id }, include: { items: true, payments: true } }),
  findByIdempotency: (customerId, idempotencyKey, c = db) =>
    c.order.findUnique({
      where: { customerId_idempotencyKey: { customerId, idempotencyKey } },
      include: customerInclude,
    }),
  /** Customer-scoped (IDOR-safe). */
  findForCustomer: (id, customerId, c = db) =>
    c.order.findFirst({ where: { id, customerId }, include: customerInclude }),
  listForCustomer: ({ customerId, skip, take }, c = db) =>
    Promise.all([
      c.order.findMany({
        where: { customerId, status: { not: 'PENDING_PAYMENT' } },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: customerInclude,
      }),
      c.order.count({ where: { customerId, status: { not: 'PENDING_PAYMENT' } } }),
    ]),
  update: (id, data, c = db) => c.order.update({ where: { id }, data }),
  /** Conditional status change (optimistic guard). */
  transition: (id, fromStatuses, data, c = db) =>
    c.order.updateMany({ where: { id, status: { in: fromStatuses } }, data }),
  lockById: (id, c) => c.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`,
  listAdmin: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.order.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { firstName: true, lastName: true, phone: true } },
          items: { select: { id: true, status: true, mode: true, titleSnapshot: true } },
        },
      }),
      c.order.count({ where }),
    ]),
  findAdmin: (id, c = db) =>
    c.order.findUnique({
      where: { id },
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            phone: true,
            email: true,
            codBlocked: true,
          },
        },
        items: {
          include: {
            vendor: { select: { id: true, vendorCode: true, businessName: true } },
            deposit: true,
            qcChecks: { orderBy: { createdAt: 'desc' } },
            statusHistory: { orderBy: { createdAt: 'asc' } },
            rentalBlock: true,
          },
        },
        payments: { include: { refunds: true } },
        deliveryTasks: {
          include: { assignee: { select: { id: true, firstName: true, lastName: true } } },
        },
        codCollections: true,
        invoices: true,
      },
    }),
  expiredUnpaid: (c = db) =>
    c.order.findMany({
      where: { status: 'PENDING_PAYMENT', holdExpiresAt: { lt: new Date() } },
      select: { id: true },
    }),
  countRecentCancellations: (customerId, since, c = db) =>
    c.order.count({ where: { customerId, status: 'CANCELLED', cancelledAt: { gte: since } } }),
};

export const orderItemModel = {
  findById: (id, c = db) =>
    c.orderItem.findUnique({
      where: { id },
      include: { order: true, deposit: true, rentalBlock: true },
    }),
  findForCustomer: (id, customerId, c = db) =>
    c.orderItem.findFirst({ where: { id, order: { customerId } }, include: { order: true } }),
  update: (id, data, c = db) => c.orderItem.update({ where: { id }, data }),
  transition: (id, from, data, c = db) =>
    c.orderItem.updateMany({ where: { id, status: from }, data }),
  addEvent: (data, c = db) => c.orderItemEvent.create({ data }),
  updateManyByOrder: (orderId, data, c = db) =>
    c.orderItem.updateMany({ where: { orderId }, data }),
  /** Vendor view: scoped by vendorId; includes only the order fields vendors may see. */
  listForVendor: ({ vendorId, where = {}, skip, take }, c = db) =>
    Promise.all([
      c.orderItem.findMany({
        where: { ...where, vendorId, status: { not: 'PENDING_PAYMENT' } },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          order: {
            select: {
              orderNumber: true,
              shippingAddress: true,
              createdAt: true,
              customer: { select: { firstName: true } },
            },
          },
        },
      }),
      c.orderItem.count({ where: { ...where, vendorId, status: { not: 'PENDING_PAYMENT' } } }),
    ]),
  dueForReturn: (before, c = db) =>
    c.orderItem.findMany({
      where: { mode: 'RENT', status: 'DELIVERED', rentEnd: { lte: before } },
      include: { order: true },
    }),
  buyItemsPastReturnWindow: (c = db) =>
    c.orderItem.findMany({
      where: { mode: 'BUY', status: 'DELIVERED', returnWindowEndsAt: { lt: new Date() } },
    }),
  payableForVendor: (vendorId, c = db) =>
    c.orderItem.findMany({
      where: {
        vendorId,
        payoutId: null,
        razorpayTransferId: null,
        status: {
          in: [
            'DELIVERED',
            'COMPLETED',
            'RETURN_SCHEDULED',
            'PICKED_UP',
            'RETURN_QC',
            'RETURNED_TO_VENDOR',
          ],
        },
      },
      include: {
        order: {
          select: { id: true, orderNumber: true, paymentMethod: true, paymentStatus: true },
        },
      },
    }),
};
