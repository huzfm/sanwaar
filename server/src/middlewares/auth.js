import { COOKIES } from '#src/config/constants.js';
import { ADMIN_APP_ROLES, ROLES } from '#src/config/permissions.js';
import { tokenService } from '#src/services/token.service.js';
import { userModel } from '#src/models/user.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { getContext } from '#src/utils/requestContext.js';

const LOGIN_ALLOWED_STATUSES = new Set(['ACTIVE', 'PENDING_APPROVAL']);

/**
 * Verify the access-token cookie for one audience ('WEB' | 'ADMIN') and load the user.
 * A WEB token only ever authenticates customers; an ADMIN token only staff/vendor/artist roles.
 * @param {'WEB'|'ADMIN'} audience
 * @param {{ optional?: boolean, allowPasswordChangePending?: boolean }} [opts]
 */
export const authenticate = (audience, opts = {}) =>
  Object.assign(authenticateWith(audience, opts), {
    openapi: { auth: audience, optional: Boolean(opts.optional) },
  });

const authenticateWith = (audience, opts) => async (req, _res, next) => {
  try {
    const token = req.cookies?.[COOKIES[audience].access];
    if (!token) {
      if (opts.optional) return next();
      throw ApiError.unauthenticated();
    }
    const claims = await tokenService.verifyAccessToken(token, audience);
    if (!claims) throw ApiError.unauthenticated('Session expired');
    if (await tokenService.isSessionRevoked(claims.sid))
      throw ApiError.unauthenticated('Session revoked');

    const user = await userModel.findAuthById(claims.sub);
    if (!user || !LOGIN_ALLOWED_STATUSES.has(user.status) || user.tokenVersion !== claims.ver) {
      throw ApiError.unauthenticated('Session expired');
    }
    const roleOk =
      audience === 'WEB' ? user.role === ROLES.CUSTOMER : ADMIN_APP_ROLES.has(user.role);
    if (!roleOk) throw ApiError.unauthenticated();
    if (user.mustChangePassword && !opts.allowPasswordChangePending) {
      throw new ApiError(
        403,
        'PASSWORD_CHANGE_REQUIRED',
        'Please change your password to continue',
      );
    }

    req.user = { id: user.id, role: user.role, status: user.status, sid: claims.sid, audience };
    const ctx = getContext();
    if (ctx) ctx.userId = user.id;
    next();
  } catch (err) {
    if (opts.optional && err instanceof ApiError && err.status === 401) return next();
    next(err);
  }
};

/** Only allow fully-active accounts (e.g. vendors must be approved to sell). */
export const requireActive = (req, _res, next) =>
  req.user?.status === 'ACTIVE'
    ? next()
    : next(ApiError.forbidden('Your account is awaiting approval'));
