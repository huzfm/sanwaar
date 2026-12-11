import { db } from './db.js';

export const emailTokenModel = {
  create: (data, c = db) => c.emailToken.create({ data }),
  findValid: (tokenHash, purpose, c = db) =>
    c.emailToken.findFirst({
      where: { tokenHash, purpose, usedAt: null, expiresAt: { gt: new Date() } },
    }),
  use: (id, c = db) =>
    c.emailToken.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } }),
  invalidateForUser: (userId, purpose, c = db) =>
    c.emailToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: new Date() },
    }),
};
