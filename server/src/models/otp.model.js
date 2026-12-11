import { db } from './db.js';

export const otpModel = {
  create: (data, c = db) => c.otpChallenge.create({ data }),
  latestActive: (targetHash, purpose, c = db) =>
    c.otpChallenge.findFirst({
      where: { targetHash, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    }),
  incrementAttempts: (id, c = db) =>
    c.otpChallenge.update({
      where: { id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true, maxAttempts: true },
    }),
  /** Single-use: returns count 0 if already consumed. */
  consume: (id, c = db) =>
    c.otpChallenge.updateMany({
      where: { id, consumedAt: null },
      data: { consumedAt: new Date() },
    }),
  invalidateAll: (targetHash, purpose, c = db) =>
    c.otpChallenge.updateMany({
      where: { targetHash, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    }),
  purgeOlderThan: (before, c = db) =>
    c.otpChallenge.deleteMany({ where: { createdAt: { lt: before } } }),
};
