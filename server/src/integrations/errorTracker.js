import { env } from '#src/config/env.js';
import { logger } from '#src/utils/logger.js';

/**
 * Error tracking hook. Sentry-ready: install @sentry/node and wire `init`/`capture`
 * here when SENTRY_DSN is set. Until then errors are only logged.
 */
export const errorTracker = {
  enabled: Boolean(env.SENTRY_DSN),
  /** @param {unknown} err @param {Record<string, unknown>} [context] */
  capture(err, context) {
    if (!this.enabled) return;
    logger.debug({ context }, 'errorTracker.capture (no provider configured)');
  },
};
