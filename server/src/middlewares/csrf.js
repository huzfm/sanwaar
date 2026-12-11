import { COOKIES } from '#src/config/constants.js';
import { env } from '#src/config/env.js';
import { ApiError } from '#src/utils/ApiError.js';
import { randomToken, safeEqual } from '#src/utils/crypto.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const cookieOpts = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'strict',
  domain: env.COOKIE_DOMAIN || undefined,
  path: '/',
  maxAge: 7 * 24 * 3600 * 1000,
});

/** GET /csrf: returns the (existing or new) CSRF token; the client sends it back as X-CSRF-Token. */
export function issueCsrf(req, res) {
  let token = req.cookies?.[COOKIES.CSRF];
  if (!token || token.length < 32) {
    token = randomToken(32);
    res.cookie(COOKIES.CSRF, token, cookieOpts());
  }
  res.json({ success: true, data: { csrfToken: token }, error: null });
}

/**
 * Double-submit check for state-changing requests. SameSite cookies already block most CSRF;
 * this is defence in depth. Webhooks and signed upload URLs are mounted before this middleware.
 */
export function verifyCsrf(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const cookie = req.cookies?.[COOKIES.CSRF];
  const header = req.get('x-csrf-token');
  if (!cookie || !header || !safeEqual(cookie, header)) {
    return next(
      new ApiError(403, 'CSRF_FAILED', 'Security check failed. Please refresh and try again.'),
    );
  }
  next();
}
