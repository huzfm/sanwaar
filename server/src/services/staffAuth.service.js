import { env } from '#src/config/env.js';
import { ADMIN_APP_ROLES, ROLES, TOTP_REQUIRED_ROLES } from '#src/config/permissions.js';
import { userModel } from '#src/models/user.model.js';
import { vendorModel, vendorKycModel } from '#src/models/vendor.model.js';
import { cityModel } from '#src/models/city.model.js';
import { sequenceModel } from '#src/models/sequence.model.js';
import { transaction } from '#src/models/db.js';
import { redis } from '#src/integrations/redis.js';
import { ApiError } from '#src/utils/ApiError.js';
import { decryptField, encryptField } from '#src/utils/crypto.js';
import { hashPassword, verifyPassword } from '#src/utils/password.js';
import { generateTotpSecret, totpUri, verifyTotp } from '#src/utils/totp.js';
import { authShared } from './auth.service.js';
import { otpService } from './otp.service.js';
import { tokenService } from './token.service.js';
import { auditService, AUDIT } from './audit.service.js';

/** Roles allowed to sign in to the admin app with a phone OTP (no TOTP requirement). */
const OTP_ROLES = new Set([ROLES.VENDOR, ROLES.DELIVERY_EXECUTIVE, ROLES.ARTIST]);
const blocked = (u) => ['SUSPENDED', 'DEACTIVATED', 'DELETED'].includes(u.status);
const eligible = (u) => u && ADMIN_APP_ROLES.has(u.role) && !blocked(u);
const totpAad = (userId) => `totp:${userId}`;

/** Decide the next login step for an authenticated-by-password user. */
async function nextStep(user, res, ctx) {
  if (user.mustChangePassword) {
    return {
      step: 'CHANGE_PASSWORD',
      challengeToken: await tokenService.signChallenge(
        user.id,
        'CHANGE_PASSWORD',
        user.tokenVersion,
      ),
    };
  }
  if (user.totpEnabledAt) {
    return {
      step: 'VERIFY_TOTP',
      challengeToken: await tokenService.signChallenge(user.id, 'VERIFY_TOTP', user.tokenVersion),
    };
  }
  if (TOTP_REQUIRED_ROLES.has(user.role)) {
    return {
      step: 'SETUP_TOTP',
      challengeToken: await tokenService.signChallenge(user.id, 'SETUP_TOTP', user.tokenVersion),
    };
  }
  await tokenService.startSession(res, user, 'ADMIN', ctx);
  await authShared.markLoggedIn(user, ctx, 'ADMIN');
  return { step: 'DONE', user };
}

async function loadChallengeUser(token, purposes) {
  const claims = await tokenService.consumeChallenge(token, purposes);
  const user = await userModel.findById(claims.sub);
  if (!eligible(user) || user.tokenVersion !== claims.ver)
    throw ApiError.unauthenticated('Please sign in again');
  return { user, claims };
}

async function checkTotp(user, code, ctx) {
  const secret = decryptField(user.totpSecretEnc, totpAad(user.id));
  const step = verifyTotp(secret, code);
  if (step === null) {
    await authShared.registerFailure(user, ctx); // wrong codes count toward lockout
    throw ApiError.unauthenticated('Invalid authentication code');
  }
  // Replay protection: each time-step can be used once.
  const fresh = await redis.set(`totp:used:${user.id}:${step}`, '1', 'EX', 120, 'NX');
  if (!fresh) throw ApiError.unauthenticated('This code was already used. Wait for the next one.');
}

export const staffAuthService = {
  async login({ email, password }, res, ctx) {
    const found = await userModel.findByEmail(email);
    const user = eligible(found) ? found : null;
    await authShared.checkPassword(user, password, ctx);
    if (user.role === ROLES.VENDOR && !user.emailVerifiedAt) {
      await authShared.sendVerificationEmail(user, env.ADMIN_ORIGIN);
      throw new ApiError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please verify your email. We have sent you a new link.',
      );
    }
    return nextStep(user, res, ctx);
  },

  async changeInitialPassword({ challengeToken, newPassword }, res, ctx) {
    const { user } = await loadChallengeUser(challengeToken, ['CHANGE_PASSWORD']);
    if (await verifyPassword(user.passwordHash, newPassword))
      throw ApiError.badRequest('Choose a password different from the temporary one');
    const updated = await userModel.update(user.id, {
      passwordHash: await hashPassword(newPassword),
      mustChangePassword: false,
      tokenVersion: { increment: 1 },
    });
    await auditService.record({
      ...ctx,
      actorId: user.id,
      actorRole: user.role,
      action: AUDIT.PASSWORD_CHANGED,
      entityType: 'user',
      entityId: user.id,
      metadata: { initial: true },
    });
    return nextStep(updated, res, ctx);
  },

  async setupTotp({ challengeToken }) {
    const { user } = await loadChallengeUser(challengeToken, ['SETUP_TOTP']);
    const secret = generateTotpSecret();
    await userModel.update(user.id, { totpSecretEnc: encryptField(secret, totpAad(user.id)) });
    return {
      secret,
      otpauthUrl: totpUri(secret, user.email),
      challengeToken: await tokenService.signChallenge(user.id, 'ENABLE_TOTP', user.tokenVersion),
    };
  },

  async enableTotp({ challengeToken, code }, res, ctx) {
    const { user } = await loadChallengeUser(challengeToken, ['ENABLE_TOTP']);
    if (!user.totpSecretEnc) throw ApiError.badRequest('Start TOTP setup first');
    await checkTotp(user, code, ctx);
    const updated = await userModel.update(user.id, { totpEnabledAt: new Date() });
    await auditService.record({
      ...ctx,
      actorId: user.id,
      actorRole: user.role,
      action: AUDIT.TOTP_ENABLED,
      entityType: 'user',
      entityId: user.id,
    });
    return nextStep(updated, res, ctx);
  },

  async verifyTotp({ challengeToken, code }, res, ctx) {
    const { user } = await loadChallengeUser(challengeToken, ['VERIFY_TOTP']);
    await checkTotp(user, code, ctx);
    await tokenService.startSession(res, user, 'ADMIN', ctx);
    await authShared.markLoggedIn(user, ctx, 'ADMIN');
    return { step: 'DONE', user };
  },

  async requestOtp({ phone, ip }) {
    const user = await userModel.findByPhone(phone);
    return otpService.requestLoginOtp({
      phone,
      ip,
      deliver: Boolean(eligible(user) && OTP_ROLES.has(user.role)),
    });
  },

  async verifyOtp({ phone, code }, res, ctx) {
    await otpService.verifyLoginOtp({ phone, code });
    const user = await userModel.findByPhone(phone);
    if (!eligible(user) || !OTP_ROLES.has(user.role))
      throw ApiError.badRequest('Invalid or expired code');
    if (user.mustChangePassword && user.passwordHash) return nextStep(user, res, ctx);
    await tokenService.startSession(res, user, 'ADMIN', ctx);
    await authShared.markLoggedIn(user, ctx, 'ADMIN');
    return { step: 'DONE', user };
  },

  /** Vendor self-signup: account starts PENDING_APPROVAL until an admin approves the vendor. */
  async vendorSignup(input, ctx) {
    const city = await cityModel.findById(input.cityId);
    if (!city) throw ApiError.validation([{ path: 'cityId', message: 'Unknown city' }]);
    const [byEmail, byPhone] = await Promise.all([
      userModel.findByEmail(input.email),
      userModel.findByPhone(input.phone),
    ]);
    if (byEmail || byPhone) {
      return {
        message: 'If these details can be used, we have sent a verification link to your email.',
      };
    }
    const passwordHash = await hashPassword(input.password);
    const user = await transaction(async (tx) => {
      const u = await userModel.create(
        {
          role: ROLES.VENDOR,
          status: 'PENDING_APPROVAL',
          email: input.email,
          phone: input.phone,
          passwordHash,
          firstName: input.contactName,
        },
        tx,
      );
      const n = await sequenceModel.next('vendor_code', tx);
      const vendor = await vendorModel.create(
        {
          userId: u.id,
          vendorCode: `VND-${String(n).padStart(5, '0')}`,
          businessName: input.businessName,
          contactName: input.contactName,
          phone: input.phone,
          email: input.email,
          address: input.address,
          cityId: city.id,
        },
        tx,
      );
      await vendorKycModel.upsert(vendor.id, { status: 'NOT_SUBMITTED' }, tx);
      await authShared.recordConsents(u.id, ctx.ip, tx);
      return u;
    });
    await authShared.sendVerificationEmail(user, env.ADMIN_ORIGIN);
    return {
      message: 'If these details can be used, we have sent a verification link to your email.',
    };
  },

  verifyEmail: (token) => authShared.verifyEmail(token),
  forgotPassword: (email) =>
    authShared.requestPasswordReset(email, env.ADMIN_ORIGIN, (r) => ADMIN_APP_ROLES.has(r)),
  resetPassword: (token, password, ctx) => authShared.resetPassword(token, password, ctx),
};
