import { db } from './db.js';

export const inventoryModel = {
  listForProduct: (productId, c = db) =>
    c.inventoryItem.findMany({ where: { productId }, orderBy: { size: 'asc' } }),
  findById: (id, c = db) =>
    c.inventoryItem.findUnique({ where: { id }, include: { product: true } }),
  findForProduct: (id, productId, c = db) =>
    c.inventoryItem.findFirst({ where: { id, productId } }),
  create: (data, c = db) => c.inventoryItem.create({ data }),
  update: (id, data, c = db) => c.inventoryItem.update({ where: { id }, data }),
  /** Row lock (SELECT ... FOR UPDATE) so concurrent bookings of the same unit serialize. */
  lock: (id, c) =>
    c.$queryRaw`SELECT id, status FROM inventory_items WHERE id = ${id}::uuid FOR UPDATE`,
  /** Conditional reserve for purchase; returns count 0 if not available. */
  reserve: (id, orderId, until, c = db) =>
    c.inventoryItem.updateMany({
      where: {
        id,
        OR: [{ status: 'AVAILABLE' }, { status: 'RESERVED', reservedUntil: { lt: new Date() } }],
      },
      data: { status: 'RESERVED', reservedOrderId: orderId, reservedUntil: until },
    }),
  release: (id, orderId, c = db) =>
    c.inventoryItem.updateMany({
      where: { id, status: 'RESERVED', reservedOrderId: orderId },
      data: { status: 'AVAILABLE', reservedOrderId: null, reservedUntil: null },
    }),
  markSold: (id, orderId, c = db) =>
    c.inventoryItem.updateMany({
      where: { id, reservedOrderId: orderId },
      data: { status: 'SOLD', reservedUntil: null },
    }),
};

export const rentalBlockModel = {
  create: (data, c = db) => c.rentalBlock.create({ data }),
  activeForItems: (inventoryItemIds, from, to, c = db) =>
    c.rentalBlock.findMany({
      where: {
        inventoryItemId: { in: inventoryItemIds },
        status: { in: ['HELD', 'ACTIVE'] },
        blockedFrom: { lt: to },
        blockedTo: { gt: from },
      },
      select: {
        inventoryItemId: true,
        blockedFrom: true,
        blockedTo: true,
        status: true,
        heldUntil: true,
      },
    }),
  hasFutureActive: (inventoryItemId, c = db) =>
    c.rentalBlock.count({
      where: { inventoryItemId, status: { in: ['HELD', 'ACTIVE'] }, blockedTo: { gt: new Date() } },
    }),
  activateForOrderItems: (orderItemIds, c = db) =>
    c.rentalBlock.updateMany({
      where: { orderItemId: { in: orderItemIds }, status: 'HELD' },
      data: { status: 'ACTIVE', heldUntil: null },
    }),
  releaseForOrderItems: (orderItemIds, c = db) =>
    c.rentalBlock.updateMany({
      where: { orderItemId: { in: orderItemIds }, status: { in: ['HELD', 'ACTIVE'] } },
      data: { status: 'RELEASED' },
    }),
  findByOrderItem: (orderItemId, c = db) => c.rentalBlock.findUnique({ where: { orderItemId } }),
  update: (id, data, c = db) => c.rentalBlock.update({ where: { id }, data }),
  listMaintenance: (inventoryItemId, c = db) =>
    c.rentalBlock.findMany({
      where: {
        inventoryItemId,
        kind: 'MAINTENANCE',
        status: 'ACTIVE',
        blockedTo: { gt: new Date() },
      },
    }),
  releaseMaintenance: (id, inventoryItemId, c = db) =>
    c.rentalBlock.updateMany({
      where: { id, inventoryItemId, kind: 'MAINTENANCE' },
      data: { status: 'RELEASED' },
    }),
  /** Expired holds that were never paid (safety net in addition to the hold-expiry job). */
  expiredHolds: (c = db) =>
    c.rentalBlock.findMany({
      where: { status: 'HELD', heldUntil: { lt: new Date() } },
      select: { orderItemId: true },
    }),
};
