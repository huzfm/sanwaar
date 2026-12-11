import { userModel } from '#src/models/user.model.js';
import { refreshTokenModel } from '#src/models/refreshToken.model.js';
import { consentModel, dataRequestModel, exportUserData } from '#src/models/privacy.model.js';
import { orderModel } from '#src/models/order.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { hashPassword, verifyPassword } from '#src/utils/password.js';
import { COOKIES } from '#src/config/constants.js';
import { tokenService } from './token.service.js';
import { auditService, AUDIT } from './audit.service.js';

/** Session, password and privacy (DPDP) operations for the signed-in user (both apps). */
export const accountService = {
  me: (userId) => userModel.findById(userId),

  async updateProfile(userId, { firstName, lastName }) {
    return userModel.update(userId, { firstName, lastName });
  },

  async refresh(req, res, aud, ctx) {
    const raw = req.cookies?.[COOKIES[aud].refresh];
    try {
      const {
        userId,
        familyId,
        raw: nextRaw,
      } = await tokenService.rotate(raw, aud, ctx, (row) =>
        auditService.record({
          ...ctx,
          actorId: row.userId,
          action: AUDIT.TOKEN_REUSE,
          entityType: 'user',
          entityId: row.userId,
          metadata: { familyId: row.familyId },
        }),
      );
      const user = await userModel.findById(userId);
      const allowed = user && ['ACTIVE', 'PENDING_APPROVAL'].includes(user.status);
      if (!allowed) {
        await tokenService.revokeFamily(familyId, 'user_inactive');
        throw ApiError.unauthenticated();
      }
      await tokenService.setCookies(res, user, aud, familyId, nextRaw);
      return user;
    } catch (err) {
      if (err?.code !== 'REFRESH_RACE') tokenService.clearCookies(res, aud);
      throw err;
    }
  },

  async logout(req, res, aud, ctx) {
    if (req.user?.sid) await tokenService.revokeFamily(req.user.sid, 'logout');
    tokenService.clearCookies(res, aud);
    if (req.user)
      await auditService.record({
        ...ctx,
        action: AUDIT.LOGOUT,
        entityType: 'user',
        entityId: req.user.id,
      });
  },

  async logoutAll(req, res, aud, ctx) {
    await userModel.bumpTokenVersion(req.user.id);
    await tokenService.revokeAllForUser(req.user.id, 'logout_all');
    tokenService.clearCookies(res, aud);
    await auditService.record({
      ...ctx,
      action: AUDIT.SESSIONS_REVOKED,
      entityType: 'user',
      entityId: req.user.id,
      metadata: { scope: 'all' },
    });
  },

  async sessions(userId, currentSid) {
    const rows = await refreshTokenModel.activeSessions(userId);
    return rows.map((r) => ({ ...r, current: r.familyId === currentSid }));
  },

  async revokeSession(userId, familyId, ctx) {
    const owned = await refreshTokenModel.familyBelongsTo(familyId, userId);
    if (!owned) throw ApiError.notFound('Session not found');
    await tokenService.revokeFamily(familyId, 'user_revoked');
    await auditService.record({
      ...ctx,
      action: AUDIT.SESSIONS_REVOKED,
      entityType: 'user',
      entityId: userId,
      metadata: { familyId },
    });
  },

  /** Changing the password signs out every other device, then re-issues this session. */
  async changePassword(req, res, aud, { currentPassword, newPassword }, ctx) {
    const user = await userModel.findById(req.user.id);
    if (user.passwordHash && !(await verifyPassword(user.passwordHash, currentPassword ?? ''))) {
      throw ApiError.badRequest('Current password is incorrect');
    }
    const updated = await userModel.update(user.id, {
      passwordHash: await hashPassword(newPassword),
      mustChangePassword: false,
      tokenVersion: { increment: 1 },
    });
    await tokenService.revokeAllForUser(user.id, 'password_changed');
    await tokenService.startSession(res, updated, aud, ctx);
    await auditService.record({
      ...ctx,
      action: AUDIT.PASSWORD_CHANGED,
      entityType: 'user',
      entityId: user.id,
    });
  },

  consents: (userId) => consentModel.listForUser(userId),

  async exportData(userId, ctx) {
    const data = await exportUserData(userId);
    await auditService.record({
      ...ctx,
      action: AUDIT.DATA_EXPORT,
      entityType: 'user',
      entityId: userId,
      metadata: { self: true },
    });
    return { exportedAt: new Date().toISOString(), data };
  },

  /** Request deletion: blocked while orders/rentals are active; processed by the retention job. */
  async requestDeletion(userId, reason, ctx) {
    const [open] = await Promise.all([
      orderModel.listForCustomer({ customerId: userId, skip: 0, take: 50 }),
    ]);
    const active = open[0].some((o) => ['CONFIRMED', 'IN_PROGRESS', 'DISPUTED'].includes(o.status));
    if (active)
      throw ApiError.conflict(
        'You have active orders or rentals. Please wait until they are completed.',
      );
    const pending = await dataRequestModel.findPending(userId, 'DELETION');
    if (pending) return pending;
    const reqRow = await dataRequestModel.create({
      userId,
      type: 'DELETION',
      reason: reason ?? null,
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.DATA_DELETION,
      entityType: 'user',
      entityId: userId,
      metadata: { requested: true },
    });
    return reqRow;
  },
};
