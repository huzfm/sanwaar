import { db } from './db.js';

export const riskFlagModel = {
  create: (data, c = db) => c.riskFlag.create({ data }),
  openOfType: (userId, type, c = db) =>
    c.riskFlag.findFirst({ where: { userId, type, resolvedAt: null } }),
  list: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.riskFlag.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { firstName: true, lastName: true, phone: true, codBlocked: true } },
        },
      }),
      c.riskFlag.count({ where }),
    ]),
  resolve: (id, resolvedById, c = db) =>
    c.riskFlag.update({ where: { id }, data: { resolvedAt: new Date(), resolvedById } }),
};
