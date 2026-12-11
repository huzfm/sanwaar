import { db } from './db.js';

export const uploadModel = {
  create: (data, c = db) => c.upload.create({ data }),
  findForOwner: (id, ownerId, c = db) => c.upload.findFirst({ where: { id, ownerId } }),
  findReadyForOwner: (ids, ownerId, purpose, c = db) =>
    c.upload.findMany({ where: { id: { in: ids }, ownerId, purpose, status: 'READY' } }),
  update: (id, data, c = db) => c.upload.update({ where: { id }, data }),
  markAttached: (ids, c = db) =>
    c.upload.updateMany({ where: { id: { in: ids } }, data: { status: 'ATTACHED' } }),
  expired: (c = db) =>
    c.upload.findMany({
      where: { status: { in: ['PENDING', 'READY', 'REJECTED'] }, expiresAt: { lt: new Date() } },
      take: 500,
    }),
  remove: (id, c = db) => c.upload.delete({ where: { id } }),
};
