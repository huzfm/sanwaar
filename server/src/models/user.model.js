import { db } from './db.js';

const authSelect = {
  id: true,
  role: true,
  status: true,
  tokenVersion: true,
  mustChangePassword: true,
};

export const userModel = {
  findAuthById: (id, c = db) => c.user.findUnique({ where: { id }, select: authSelect }),
  findById: (id, c = db) => c.user.findUnique({ where: { id } }),
  findByPhone: (phone, c = db) => c.user.findUnique({ where: { phone } }),
  findByEmail: (email, c = db) => c.user.findUnique({ where: { email } }),
  create: (data, c = db) => c.user.create({ data }),
  update: (id, data, c = db) => c.user.update({ where: { id }, data }),
  incrementFailedLogin: (id, c = db) =>
    c.user.update({
      where: { id },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    }),
  bumpTokenVersion: (id, c = db) =>
    c.user.update({ where: { id }, data: { tokenVersion: { increment: 1 } } }),
  list: ({ where, skip, take, orderBy = { createdAt: 'desc' } }, c = db) =>
    Promise.all([c.user.findMany({ where, skip, take, orderBy }), c.user.count({ where })]),
  countCompletedOrders: (userId, c = db) =>
    c.order.count({ where: { customerId: userId, status: 'COMPLETED' } }),
};
