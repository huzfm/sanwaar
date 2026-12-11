import { env } from '#src/config/env.js';
import { ROLES } from '#src/config/permissions.js';
import { LOCKOUT } from '#src/config/constants.js';
import { userModel } from '#src/models/user.model.js';
import { emailTokenModel } from '#src/models/emailToken.model.js';
import { consentModel } from '#src/models/privacy.model.js';
import { transaction } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { randomToken, sha256 } from '#src/utils/crypto.js';
import { hashPassword, verifyPassword } from '#src/utils/password.js';
import { otpService } from './otp.service.js';
import { tokenService } from './token.service.js';
import { notificationService } from './notification.service.js';
import { settingsService } from './settings.service.js';
import { auditService, AUDIT } from './audit.service.js';

const VERIFY_TTL_MS = 24 * 3600 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const INVALID_LOGIN = 'Invalid email or password';

/** Shared helpers for both apps. */
export const authShared = {
  async recordConsents(userId, ip, tx) {
    const privacy = await settingsService.get('privacy');
    await consentModel.createMany(
      [
        { userId, purpose: 'terms_of_service', granted: true, version: privacy.termsVersion, ip },
        { userId, purpose: 'privacy_policy', granted: true, version: privacy.privacyVersion, ip },
      ],
      tx,
    );
  },

  async sendVerificationEmail(user, origin) {
    const raw = randomToken(32);
    await emailTokenModel.invalidateForUser(user.id, 'VERIFY_EMAIL');
    await emailTokenModel.create({
      userId: user.id,
      purpose: 'VERIFY_EMAIL',
      tokenHash: sha256(raw),
      expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
    });
    await notificationService.sendSecretEmail(user.email, 'EMAIL_VERIFY', {
      name: user.firstName,
      link: `${origin}/verify-email?token=${encodeURIComponent(raw)}`,
    });
  },

  async verifyEmail(rawToken) {
    const tokenHash = sha256(String(rawToken));
    const row = await emailTokenModel.findValid(tokenHash, 'VERIFY_EMAIL');
    if (!row) throw ApiError.badRequest('This link is invalid or has expired');
    const used = await emailTokenModel.use(row.id);
    if (used.count === 0) throw ApiError.badRequest('This link is invalid or has expired');
    await userModel.update(row.userId, { emailVerifiedAt: new Date() });
    return { verified: true };
  },

  async requestPasswordReset(emailAddr, origin, roleFilter) {
    const user = await userModel.findByEmail(emailAddr);
    // Always respond the same way; only send when an eligible account exists.
    if (user && roleFilter(user.role) && user.status !== 'DELETED') {
      const raw = randomToken(32);
      await emailTokenModel.invalidateForUser(user.id, 'RESET_PASSWORD');
      await emailTokenModel.create({
        userId: user.id,
        purpose: 'RESET_PASSWORD',
        tokenHash: sha256(raw),
        expiresAt: new Date(Date.now() + RESET_TTL_MS),
      });
      await notificationService.sendSecretEmail(user.email, 'PASSWORD_RESET', {
        name: user.firstName,
        link: `${origin}/reset-password?token=${encodeURIComponent(raw)}`,
      });
    }
    return { sent: true };
  },

  async resetPassword(rawToken, newPassword, ctx) {
    const row = await emailTokenModel.findValid(sha256(String(rawToken)), 'RESET_PASSWORD');
    if (!row) throw ApiError.badRequest('This link is invalid or has expired');
    const used = await emailTokenModel.use(row.id);
    if (used.count === 0) throw ApiError.badRequest('This link is invalid or has expired');
    const passwordHash = await hashPassword(newPassword);
    await userModel.update(row.userId, {
      passwordHash,
      failedLoginCount: 0,
      lockedUntil: null,
      emailVerifiedAt: new Date(), // the reset link proves mailbox ownership
      tokenVersion: { increment: 1 },
    });
    await tokenService.revokeAllForUser(row.userId, 'password_reset');
    await auditService.record({
      ...ctx,
      actorId: row.userId,
      action: AUDIT.PASSWORD_RESET,
      entityType: 'user',
      entityId: row.userId,
    });
    return { reset: true };
  },

  /**
   * Password check with lockout. Throws generic errors; never reveals whether the email exists.
   * @returns {Promise<any>} the user
   */
  async checkPassword(user, password, ctx) {
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      await verifyPassword(null, password); // keep timing similar
      throw new ApiError(
        423,
        'ACCOUNT_LOCKED',
        'Too many failed attempts. Try again in a few minutes or reset your password.',
      );
    }
    const ok = await verifyPassword(user?.passwordHash, password);
    if (!user || !ok) {
      if (user) await this.registerFailure(user, ctx);
      throw ApiError.unauthenticated(INVALID_LOGIN);
    }
    return user;
  },

  /** Count a failed credential attempt; lock the account after repeated failures. */
  async registerFailure(user, ctx) {
    const { failedLoginCount } = await userModel.incrementFailedLogin(user.id);
    if (failedLoginCount >= LOCKOUT.MAX_FAILURES) {
      await userModel.update(user.id, {
        lockedUntil: new Date(Date.now() + LOCKOUT.LOCK_MINUTES * 60_000),
        failedLoginCount: 0,
      });
      await auditService.record({
        ...ctx,
        actorId: user.id,
        action: AUDIT.LOGIN_LOCKED,
        entityType: 'user',
        entityId: user.id,
      });
    }
    await auditService.record({
      ...ctx,
      actorId: user.id,
      action: AUDIT.LOGIN_FAILED,
      entityType: 'user',
      entityId: user.id,
    });
  },

  async markLoggedIn(user, ctx, aud) {
    await userModel.update(user.id, {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    });
    await auditService.record({
      ...ctx,
      actorId: user.id,
      actorRole: user.role,
      action: AUDIT.LOGIN_SUCCESS,
      entityType: 'user',
      entityId: user.id,
      metadata: { audience: aud },
    });
  },
};

const blocked = (u) => ['SUSPENDED', 'DEACTIVATED', 'DELETED'].includes(u.status);

/** Customer (web app) authentication. */
export const authService = {
  async requestOtp({ phone, ip }) {
    const user = await userModel.findByPhone(phone);
    // Unknown numbers can sign up; known non-customer or blocked numbers get no SMS but the same response.
    const deliver = !user || (user.role === ROLES.CUSTOMER && !blocked(user));
    return otpService.requestLoginOtp({ phone, ip, deliver });
  },

  /** Verify OTP: existing customer -> session; new number -> signup token. */
  async verifyOtp({ phone, code }, res, ctx) {
    await otpService.verifyLoginOtp({ phone, code });
    const user = await userModel.findByPhone(phone);
    if (!user)
      return { status: 'SIGNUP_REQUIRED', signupToken: await tokenService.signSignupToken(phone) };
    if (user.role !== ROLES.CUSTOMER || blocked(user)) {
      throw ApiError.forbidden(
        'This number cannot be used to sign in here. Please contact support.',
      );
    }
    if (!user.phoneVerifiedAt) await userModel.update(user.id, { phoneVerifiedAt: new Date() });
    await tokenService.startSession(res, user, 'WEB', ctx);
    await authShared.markLoggedIn(user, ctx, 'WEB');
    return { status: 'AUTHENTICATED', user };
  },

  async completeSignup({ signupToken, firstName, lastName, email }, res, ctx) {
    const claims = await tokenService.consumeSignupToken(signupToken);
    if (!claims) throw ApiError.badRequest('Your verification expired. Please request a new code.');
    if (await userModel.findByPhone(claims.phone))
      throw ApiError.conflict('An account already exists for this number');
    if (email && (await userModel.findByEmail(email)))
      throw ApiError.conflict('This email is already in use');
    const user = await transaction(async (tx) => {
      const u = await userModel.create(
        {
          role: ROLES.CUSTOMER,
          phone: claims.phone,
          phoneVerifiedAt: new Date(),
          firstName,
          lastName,
          email: email ?? null,
        },
        tx,
      );
      await authShared.recordConsents(u.id, ctx.ip, tx);
      return u;
    });
    if (email) await authShared.sendVerificationEmail(user, env.WEB_ORIGIN);
    await tokenService.startSession(res, user, 'WEB', ctx);
    await authShared.markLoggedIn(user, ctx, 'WEB');
    return { status: 'AUTHENTICATED', user };
  },

  async registerEmail({ email, password, firstName, lastName }, ctx) {
    const existing = await userModel.findByEmail(email);
    if (!existing) {
      const passwordHash = await hashPassword(password);
      const user = await transaction(async (tx) => {
        const u = await userModel.create(
          { role: ROLES.CUSTOMER, email, passwordHash, firstName, lastName },
          tx,
        );
        await authShared.recordConsents(u.id, ctx.ip, tx);
        return u;
      });
      await authShared.sendVerificationEmail(user, env.WEB_ORIGIN);
    } else if (existing.role === ROLES.CUSTOMER && !existing.emailVerifiedAt) {
      await authShared.sendVerificationEmail(existing, env.WEB_ORIGIN);
    }
    // Same response whether or not the email exists.
    return { message: 'If this email can be used, we have sent a verification link to it.' };
  },

  async loginEmail({ email, password }, res, ctx) {
    const found = await userModel.findByEmail(email);
    const user = found && found.role === ROLES.CUSTOMER && !blocked(found) ? found : null;
    await authShared.checkPassword(user, password, ctx);
    if (!user.emailVerifiedAt) {
      await authShared.sendVerificationEmail(user, env.WEB_ORIGIN);
      throw new ApiError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please verify your email. We have sent you a new link.',
      );
    }
    await tokenService.startSession(res, user, 'WEB', ctx);
    await authShared.markLoggedIn(user, ctx, 'WEB');
    return { status: 'AUTHENTICATED', user };
  },

  verifyEmail: (token) => authShared.verifyEmail(token),
  forgotPassword: (email) =>
    authShared.requestPasswordReset(email, env.WEB_ORIGIN, (r) => r === ROLES.CUSTOMER),
  resetPassword: (token, password, ctx) => authShared.resetPassword(token, password, ctx),
};
