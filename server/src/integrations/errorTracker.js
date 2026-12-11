import { env } from '#src/config/env.js';

/**
 * Error tracking hook. Sentry-ready: install @sentry/node and wire `init`/`capture`
 * here when SENTRY_DSN is set. Until then this is a no-op.
 */
export const errorTracker = {
  enabled: Boolean(env.SENTRY_DSN),
  /** @param {unknown} _err @param {Record<string, unknown>} [_context] */
  capture(_err, _context) {},
};
