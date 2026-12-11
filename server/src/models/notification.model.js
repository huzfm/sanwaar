import { db } from './db.js';

export const notificationModel = {
  create: (data, c = db) => c.notification.create({ data }),
  update: (id, data, c = db) => c.notification.update({ where: { id }, data }),
  listInApp: ({ userId, skip, take }, c = db) =>
    Promise.all([
      c.notification.findMany({
        where: { userId, channel: 'IN_APP' },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      c.notification.count({ where: { userId, channel: 'IN_APP' } }),
      c.notification.count({ where: { userId, channel: 'IN_APP', readAt: null } }),
    ]),
  markRead: (userId, ids, c = db) =>
    c.notification.updateMany({
      where: { userId, channel: 'IN_APP', readAt: null, ...(ids ? { id: { in: ids } } : {}) },
      data: { readAt: new Date() },
    }),
};
