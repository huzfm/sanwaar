import { db } from './db.js';

export const refreshTokenModel = {
  create: (data, c = db) => c.refreshToken.create({ data }),
  findByHash: (tokenHash, c = db) => c.refreshToken.findUnique({ where: { tokenHash } }),
  markReplaced: (id, replacedById, c = db) =>
    c.refreshToken.update({
      where: { id },
      data: {
        revokedAt: new Date(),
        revokeReason: 'rotated',
        replacedById,
        lastUsedAt: new Date(),
      },
    }),
  /** Atomically claim a token for rotation; returns count 0 if it was already used. */
  claim: (id, c = db) =>
    c.refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'rotated', lastUsedAt: new Date() },
    }),
  setReplacedBy: (id, replacedById, c = db) =>
    c.refreshToken.update({ where: { id }, data: { replacedById } }),
  revokeFamily: (familyId, reason, c = db) =>
    c.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: reason },
    }),
  revokeAllForUser: (userId, reason, c = db) =>
    c.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: reason },
    }),
  familiesForUser: (userId, c = db) =>
    c.refreshToken.findMany({
      where: { userId },
      select: { familyId: true },
      distinct: ['familyId'],
    }),
  /** Active sessions = the current (unrevoked) token of each family. */
  activeSessions: (userId, c = db) =>
    c.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: {
        familyId: true,
        audience: true,
        userAgent: true,
        ip: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
      },
    }),
  familyBelongsTo: (familyId, userId, c = db) =>
    c.refreshToken.findFirst({ where: { familyId, userId }, select: { id: true } }),
  purgeExpired: (before, c = db) =>
    c.refreshToken.deleteMany({ where: { expiresAt: { lt: before } } }),
};
