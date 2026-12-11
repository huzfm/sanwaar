import { db } from './db.js';

export const supportModel = {
  create: (data, c = db) => c.supportTicket.create({ data }),
  listForUser: (userId, c = db) =>
    c.supportTicket.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
  list: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.supportTicket.findMany({ where, skip, take, orderBy: { createdAt: 'desc' } }),
      c.supportTicket.count({ where }),
    ]),
  update: (id, data, c = db) => c.supportTicket.update({ where: { id }, data }),
};
