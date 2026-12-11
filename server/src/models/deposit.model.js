import { db } from './db.js';

export const depositModel = {
  create: (data, c = db) => c.deposit.create({ data }),
  findById: (id, c = db) =>
    c.deposit.findUnique({
      where: { id },
      include: {
        order: { select: { id: true, orderNumber: true, customerId: true, paymentMethod: true } },
        orderItem: true,
      },
    }),
  findByOrderItem: (orderItemId, c = db) => c.deposit.findUnique({ where: { orderItemId } }),
  update: (id, data, c = db) => c.deposit.update({ where: { id }, data }),
  transition: (id, fromStatuses, data, c = db) =>
    c.deposit.updateMany({ where: { id, status: { in: fromStatuses } }, data }),
  updateByOrder: (orderId, fromStatuses, data, c = db) =>
    c.deposit.updateMany({ where: { orderId, status: { in: fromStatuses } }, data }),
  list: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.deposit.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          order: { select: { orderNumber: true } },
          orderItem: {
            select: { titleSnapshot: true, status: true, rentEnd: true, returnedAt: true },
          },
        },
      }),
      c.deposit.count({ where }),
    ]),
};
