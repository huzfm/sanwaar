import { hasPermission } from '#src/config/permissions.js';
import { ApiError } from '#src/utils/ApiError.js';

/**
 * Require ALL listed permissions. Must run after `authenticate` (Phase 1) sets req.user.
 * Ownership checks still happen in services.
 * @param {...string} permissions
 */
export const requirePermission = (...permissions) =>
  Object.assign(
    (req, _res, next) => {
      if (!req.user) return next(ApiError.unauthenticated());
      const ok = permissions.every((p) => hasPermission(req.user.role, p));
      return ok ? next() : next(ApiError.forbidden());
    },
    { openapi: { permissions } },
  );

/** Require at least one of the listed permissions. */
export const requireAnyPermission = (...permissions) =>
  Object.assign(
    (req, _res, next) => {
      if (!req.user) return next(ApiError.unauthenticated());
      return permissions.some((p) => hasPermission(req.user.role, p))
        ? next()
        : next(ApiError.forbidden());
    },
    { openapi: { anyPermissions: permissions } },
  );
