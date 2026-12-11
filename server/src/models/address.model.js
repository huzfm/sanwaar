import { db } from './db.js';

/** Every query is scoped by userId to prevent IDOR. */
export const addressModel = {
  listForUser: (userId, c = db) =>
    c.address.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    }),
  findForUser: (id, userId, c = db) =>
    c.address.findFirst({ where: { id, userId, deletedAt: null } }),
  countForUser: (userId, c = db) => c.address.count({ where: { userId, deletedAt: null } }),
  create: (data, c = db) => c.address.create({ data }),
  update: (id, data, c = db) => c.address.update({ where: { id }, data }),
  clearDefault: (userId, c = db) =>
    c.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } }),
};
