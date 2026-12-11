import { randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { AUDIENCE, COOKIES } from '#src/config/constants.js';
import { env } from '#src/config/env.js';
import { refreshTokenModel } from '#src/models/refreshToken.model.js';
import { redis } from '#src/integrations/redis.js';
import { randomToken, sha256 } from '#src/utils/crypto.js';
import { ApiError } from '#src/utils/ApiError.js';
import { logger } from '#src/utils/logger.js';

const ISSUER = 'sanwaar-api';
const secrets = {
  WEB: new TextEncoder().encode(env.JWT_WEB_SECRET),
  ADMIN: new TextEncoder().encode(env.JWT_ADMIN_SECRET),
};
const refreshTtlMs = (aud) =>
  aud === 'WEB' ? env.WEB_REFRESH_TTL_DAYS * 86_400_000 : env.ADMIN_REFRESH_TTL_HOURS * 3_600_000;
/** Concurrent refreshes (two tabs) within this window are not treated as token theft. */
const ROTATION_GRACE_MS = 15_000;

const baseCookie = (aud) => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: aud === 'ADMIN' ? 'strict' : 'lax',
  domain: env.COOKIE_DOMAIN || undefined,
});

export const tokenService = {
  /** @param {{ id: string, role: string, tokenVersion: number }} user @param {'WEB'|'ADMIN'} aud */
  signAccessToken(user, aud, sid) {
    return new SignJWT({ role: user.role, ver: user.tokenVersion, sid })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(user.id)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE[aud])
      .setIssuedAt()
      .setExpirationTime(`${env.ACCESS_TOKEN_TTL_SEC}s`)
      .sign(secrets[aud]);
  },

  async verifyAccessToken(token, aud) {
    try {
      const { payload } = await jwtVerify(token, secrets[aud], {
        issuer: ISSUER,
        audience: AUDIENCE[aud],
        algorithms: ['HS256'],
      });
      return /** @type {{ sub: string, role: string, ver: number, sid: string }} */ (payload);
    } catch {
      return null;
    }
  },

  /** Short-lived signed challenge for multi-step admin login (password change / TOTP). */
  signChallenge(userId, purpose, ver) {
    return new SignJWT({ purpose, ver })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(`${AUDIENCE.ADMIN}-challenge`)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(secrets.ADMIN);
  },

  /** Verify and burn a challenge token (single use). */
  async consumeChallenge(token, purposes) {
    let payload;
    try {
      ({ payload } = await jwtVerify(token, secrets.ADMIN, {
        issuer: ISSUER,
        audience: `${AUDIENCE.ADMIN}-challenge`,
        algorithms: ['HS256'],
      }));
    } catch {
      throw ApiError.unauthenticated('Your sign-in step expired. Please sign in again.');
    }
    if (!purposes.includes(payload.purpose)) throw ApiError.unauthenticated('Invalid sign-in step');
    const fresh = await redis.set(`challenge:used:${payload.jti}`, '1', 'EX', 900, 'NX');
    if (!fresh) throw ApiError.unauthenticated('This sign-in step was already used');
    return /** @type {{ sub: string, purpose: string, ver: number }} */ (payload);
  },

  /** Signed short-lived token proving phone ownership for completing customer signup. */
  signSignupToken(phone) {
    return new SignJWT({ phone })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ISSUER)
      .setAudience(`${AUDIENCE.WEB}-signup`)
      .setJti(randomUUID())
      .setExpirationTime('15m')
      .sign(secrets.WEB);
  },

  async consumeSignupToken(token) {
    try {
      const { payload } = await jwtVerify(token, secrets.WEB, {
        issuer: ISSUER,
        audience: `${AUDIENCE.WEB}-signup`,
        algorithms: ['HS256'],
      });
      const fresh = await redis.set(`signup:used:${payload.jti}`, '1', 'EX', 1800, 'NX');
      if (!fresh) return null;
      return /** @type {{ phone: string }} */ (payload);
    } catch {
      return null;
    }
  },

  /**
   * Create a new session (refresh-token family) and set cookies.
   * @param {import('express').Response} res
   */
  async startSession(res, user, aud, meta, familyId = randomUUID()) {
    const raw = randomToken(48);
    await refreshTokenModel.create({
      userId: user.id,
      familyId,
      tokenHash: sha256(raw),
      audience: aud,
      expiresAt: new Date(Date.now() + refreshTtlMs(aud)),
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
      ip: meta.ip ?? null,
    });
    await this.setCookies(res, user, aud, familyId, raw);
    return familyId;
  },

  async setCookies(res, user, aud, familyId, rawRefresh) {
    const access = await this.signAccessToken(user, aud, familyId);
    const names = COOKIES[aud];
    const cookie = baseCookie(aud);
    res.cookie(names.access, access, {
      ...cookie,
      path: '/',
      maxAge: env.ACCESS_TOKEN_TTL_SEC * 1000,
    });
    res.cookie(names.refresh, rawRefresh, {
      ...cookie,
      path: names.refreshPath,
      maxAge: refreshTtlMs(aud),
    });
    // Non-secret hint so the Next.js proxy can redirect unauthenticated visitors; the API still enforces.
    res.cookie(names.session, '1', {
      ...cookie,
      httpOnly: false,
      path: '/',
      maxAge: refreshTtlMs(aud),
    });
  },

  clearCookies(res, aud) {
    const names = COOKIES[aud];
    const cookie = baseCookie(aud);
    res.clearCookie(names.access, { ...cookie, path: '/' });
    res.clearCookie(names.refresh, { ...cookie, path: names.refreshPath });
    res.clearCookie(names.session, { ...cookie, httpOnly: false, path: '/' });
  },

  /**
   * Rotate the refresh token. Reuse of an already-rotated token revokes the whole family.
   * @returns {Promise<{ userId: string, familyId: string, raw: string }>}
   */
  async rotate(rawRefresh, aud, meta, onReuse) {
    if (!rawRefresh) throw ApiError.unauthenticated();
    const row = await refreshTokenModel.findByHash(sha256(rawRefresh));
    if (!row || row.audience !== aud) throw ApiError.unauthenticated();

    if (row.revokedAt) {
      const recentlyRotated =
        row.revokeReason === 'rotated' && Date.now() - row.revokedAt.getTime() < ROTATION_GRACE_MS;
      if (recentlyRotated)
        throw new ApiError(401, 'REFRESH_RACE', 'Session refreshed elsewhere, retry');
      if (row.revokeReason === 'rotated') {
        await this.revokeFamily(row.familyId, 'reuse_detected');
        logger.warn(
          { userId: row.userId, familyId: row.familyId },
          'refresh token reuse detected; family revoked',
        );
        await onReuse?.(row);
      }
      throw ApiError.unauthenticated('Session expired');
    }
    if (row.expiresAt < new Date()) throw ApiError.unauthenticated('Session expired');

    const claimed = await refreshTokenModel.claim(row.id);
    if (claimed.count === 0)
      throw new ApiError(401, 'REFRESH_RACE', 'Session refreshed elsewhere, retry');

    const raw = randomToken(48);
    const next = await refreshTokenModel.create({
      userId: row.userId,
      familyId: row.familyId,
      tokenHash: sha256(raw),
      audience: aud,
      // Sliding expiry is capped: a family never outlives its original absolute lifetime x2.
      expiresAt: new Date(
        Math.min(Date.now() + refreshTtlMs(aud), row.createdAt.getTime() + 2 * refreshTtlMs(aud)),
      ),
      userAgent: meta.userAgent?.slice(0, 300) ?? row.userAgent,
      ip: meta.ip ?? row.ip,
    });
    await refreshTokenModel.setReplacedBy(row.id, next.id);
    return { userId: row.userId, familyId: row.familyId, raw };
  },

  async revokeFamily(familyId, reason) {
    await refreshTokenModel.revokeFamily(familyId, reason);
    await redis.set(`revoked:sid:${familyId}`, '1', 'EX', env.ACCESS_TOKEN_TTL_SEC + 60);
  },

  async revokeAllForUser(userId, reason) {
    const families = await refreshTokenModel.familiesForUser(userId);
    await refreshTokenModel.revokeAllForUser(userId, reason);
    if (families.length) {
      const pipe = redis.pipeline();
      for (const f of families)
        pipe.set(`revoked:sid:${f.familyId}`, '1', 'EX', env.ACCESS_TOKEN_TTL_SEC + 60);
      await pipe.exec();
    }
  },

  isSessionRevoked: async (sid) => Boolean(sid && (await redis.exists(`revoked:sid:${sid}`))),
};
