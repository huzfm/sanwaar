import { db } from './db.js';

export const auditModel = {
  create: (data, c = db) => c.auditLog.create({ data }),
  list: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.auditLog.findMany({ where, skip, take, orderBy: { id: 'desc' } }),
      c.auditLog.count({ where }),
    ]),
};
