import { db } from './db.js';

const taskInclude = {
  items: {
    include: {
      orderItem: {
        select: {
          id: true,
          titleSnapshot: true,
          size: true,
          mode: true,
          status: true,
          imageUrl: true,
        },
      },
    },
  },
  order: { select: { id: true, orderNumber: true, paymentMethod: true } },
};

export const deliveryTaskModel = {
  create: (data, c = db) => c.deliveryTask.create({ data }),
  findById: (id, c = db) =>
    c.deliveryTask.findUnique({ where: { id }, include: { ...taskInclude, codCollection: true } }),
  /** Executive-scoped (IDOR-safe). */
  findForAssignee: (id, assigneeId, c = db) =>
    c.deliveryTask.findFirst({
      where: { id, assigneeId },
      include: { ...taskInclude, codCollection: true },
    }),
  listForAssignee: (assigneeId, statuses, c = db) =>
    c.deliveryTask.findMany({
      where: { assigneeId, status: { in: statuses } },
      orderBy: [{ scheduledFor: 'asc' }, { createdAt: 'asc' }],
      include: taskInclude,
    }),
  list: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.deliveryTask.findMany({
        where,
        skip,
        take,
        orderBy: [{ scheduledFor: 'asc' }, { createdAt: 'desc' }],
        include: {
          ...taskInclude,
          assignee: { select: { id: true, firstName: true, lastName: true } },
        },
      }),
      c.deliveryTask.count({ where }),
    ]),
  update: (id, data, c = db) => c.deliveryTask.update({ where: { id }, data }),
  transition: (id, from, data, c = db) =>
    c.deliveryTask.updateMany({ where: { id, status: { in: from } }, data }),
  existsOpen: (orderId, type, orderItemIds, c = db) =>
    c.deliveryTask.findFirst({
      where: {
        orderId,
        type,
        status: { notIn: ['CANCELLED', 'FAILED'] },
        items: { some: { orderItemId: { in: orderItemIds } } },
      },
    }),
  cancelOpenForOrder: (orderId, c = db) =>
    c.deliveryTask.updateMany({
      where: { orderId, status: { in: ['UNASSIGNED', 'ASSIGNED'] } },
      data: { status: 'CANCELLED' },
    }),
};

export const codModel = {
  createCollection: (data, c = db) => c.codCollection.create({ data }),
  collectionsForExecutive: (executiveId, statuses, c = db) =>
    c.codCollection.findMany({
      where: { executiveId, status: { in: statuses } },
      orderBy: { collectedAt: 'asc' },
      include: { order: { select: { orderNumber: true } } },
    }),
  attachToDeposit: (ids, executiveId, depositId, c = db) =>
    c.codCollection.updateMany({
      where: { id: { in: ids }, executiveId, status: 'COLLECTED', depositId: null },
      data: { depositId, status: 'DEPOSITED' },
    }),
  setStatusForDeposit: (depositId, status, c = db) =>
    c.codCollection.updateMany({ where: { depositId }, data: { status } }),
  createDeposit: (data, c = db) => c.codDeposit.create({ data }),
  findDeposit: (id, c = db) =>
    c.codDeposit.findUnique({
      where: { id },
      include: {
        collections: true,
        executive: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
  transitionDeposit: (id, from, data, c = db) =>
    c.codDeposit.updateMany({ where: { id, status: { in: from } }, data }),
  listDeposits: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.codDeposit.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          executive: { select: { id: true, firstName: true, lastName: true } },
          _count: { select: { collections: true } },
        },
      }),
      c.codDeposit.count({ where }),
    ]),
  outstandingByExecutive: (c = db) =>
    c.codCollection.groupBy({
      by: ['executiveId', 'status'],
      where: { status: { in: ['COLLECTED', 'DEPOSITED'] } },
      _sum: { amountPaise: true },
      _count: true,
    }),
  isOrderCashReconciled: async (orderId, c = db) => {
    const rows = await c.codCollection.findMany({ where: { orderId }, select: { status: true } });
    return rows.length > 0 && rows.every((r) => r.status === 'RECONCILED');
  },
};

export const qcModel = {
  create: (data, c = db) => c.qcCheck.create({ data }),
  listForItem: (orderItemId, c = db) =>
    c.qcCheck.findMany({ where: { orderItemId }, orderBy: { createdAt: 'desc' } }),
};
