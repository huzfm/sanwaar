import { ROLES } from '#src/config/permissions.js';
import { env } from '#src/config/env.js';
import { userModel } from '#src/models/user.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { randomToken } from '#src/utils/crypto.js';
import { hashPassword } from '#src/utils/password.js';
import { tokenService } from './token.service.js';
import { notificationService } from './notification.service.js';
import { auditService, AUDIT } from './audit.service.js';

const STAFF_ROLES = [
  ROLES.MANAGER,
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
  ROLES.DELIVERY_EXECUTIVE,
  ROLES.ARTIST,
];

/** Which roles an actor may create or manage. */
function manageableRoles(actorRole) {
  switch (actorRole) {
    case ROLES.SUPER_ADMIN:
      return [ROLES.ADMIN, ROLES.MANAGER, ROLES.DELIVERY_EXECUTIVE, ROLES.ARTIST];
    case ROLES.ADMIN:
      return [ROLES.MANAGER, ROLES.DELIVERY_EXECUTIVE, ROLES.ARTIST];
    case ROLES.MANAGER:
      return [ROLES.DELIVERY_EXECUTIVE];
    default:
      return [];
  }
}

function assertCanManage(actor, targetRole) {
  if (!manageableRoles(actor.role).includes(targetRole))
    throw ApiError.forbidden('You cannot manage accounts with this role');
}

const tempPassword = () => `Sw-${randomToken(9)}`;

export const staffService = {
  manageableRoles,

  async list(actor, { role, status, q, skip, take }) {
    const roles = role ? [role] : STAFF_ROLES;
    const where = {
      role: { in: roles },
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { email: { contains: q, mode: 'insensitive' } },
              { firstName: { contains: q, mode: 'insensitive' } },
              { lastName: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    return userModel.list({ where, skip, take });
  },

  /** Create a staff account with a one-time temporary password (shown once to the creator). */
  async create(actor, input, ctx, tx) {
    assertCanManage(actor, input.role);
    if (await userModel.findByEmail(input.email, tx))
      throw ApiError.conflict('An account with this email already exists');
    if (input.phone && (await userModel.findByPhone(input.phone, tx)))
      throw ApiError.conflict('An account with this phone already exists');
    const password = tempPassword();
    const user = await userModel.create(
      {
        role: input.role,
        email: input.email,
        phone: input.phone ?? null,
        firstName: input.firstName,
        lastName: input.lastName ?? null,
        passwordHash: await hashPassword(password),
        mustChangePassword: true,
        emailVerifiedAt: new Date(),
        createdById: actor.id,
      },
      tx,
    );
    await auditService.record(
      {
        ...ctx,
        action: AUDIT.STAFF_CREATED,
        entityType: 'user',
        entityId: user.id,
        metadata: { role: input.role },
      },
      tx,
    );
    await notificationService.sendSecretEmail(user.email, 'STAFF_WELCOME', {
      name: user.firstName,
      role: input.role.replace(/_/g, ' ').toLowerCase(),
      link: env.ADMIN_ORIGIN,
      totp: [ROLES.MANAGER, ROLES.ADMIN].includes(input.role),
    });
    return { user, temporaryPassword: password };
  },

  async update(actor, userId, patch, ctx) {
    const target = await userModel.findById(userId);
    if (!target || !STAFF_ROLES.includes(target.role))
      throw ApiError.notFound('Staff member not found');
    if (target.id === actor.id && (patch.role || patch.status))
      throw ApiError.forbidden('You cannot change your own role or status');
    assertCanManage(actor, target.role);
    if (patch.role) assertCanManage(actor, patch.role);

    const data = {};
    if (patch.firstName !== undefined) data.firstName = patch.firstName;
    if (patch.lastName !== undefined) data.lastName = patch.lastName;
    if (patch.phone !== undefined) data.phone = patch.phone;
    if (patch.role && patch.role !== target.role) data.role = patch.role;
    if (patch.status && patch.status !== target.status) data.status = patch.status;
    const revoke = Boolean(data.role || (data.status && data.status !== 'ACTIVE'));
    if (revoke) data.tokenVersion = { increment: 1 };

    const updated = await userModel.update(userId, data);
    if (revoke) await tokenService.revokeAllForUser(userId, 'staff_updated');
    await auditService.record({
      ...ctx,
      action: data.role ? AUDIT.ROLE_CHANGED : AUDIT.STAFF_UPDATED,
      entityType: 'user',
      entityId: userId,
      metadata: {
        before: { role: target.role, status: target.status },
        after: { role: updated.role, status: updated.status },
      },
    });
    return updated;
  },

  async resetPassword(actor, userId, ctx) {
    const target = await userModel.findById(userId);
    if (!target || !STAFF_ROLES.includes(target.role))
      throw ApiError.notFound('Staff member not found');
    assertCanManage(actor, target.role);
    const password = tempPassword();
    await userModel.update(userId, {
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
      tokenVersion: { increment: 1 },
      lockedUntil: null,
      failedLoginCount: 0,
    });
    await tokenService.revokeAllForUser(userId, 'admin_password_reset');
    await auditService.record({
      ...ctx,
      action: AUDIT.PASSWORD_RESET,
      entityType: 'user',
      entityId: userId,
      metadata: { byAdmin: true },
    });
    return { temporaryPassword: password };
  },

  async resetTotp(actor, userId, ctx) {
    const target = await userModel.findById(userId);
    if (!target || !STAFF_ROLES.includes(target.role))
      throw ApiError.notFound('Staff member not found');
    assertCanManage(actor, target.role);
    await userModel.update(userId, {
      totpSecretEnc: null,
      totpEnabledAt: null,
      tokenVersion: { increment: 1 },
    });
    await tokenService.revokeAllForUser(userId, 'totp_reset');
    await auditService.record({
      ...ctx,
      action: AUDIT.TOTP_RESET,
      entityType: 'user',
      entityId: userId,
    });
  },
};
