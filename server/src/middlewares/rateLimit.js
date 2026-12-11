import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '#src/integrations/redis.js';
import { env, isTest } from '#src/config/env.js';
import { ApiError } from '#src/utils/ApiError.js';

/**
 * Redis-backed limiter factory so limits hold across multiple API instances.
 * @param {{ name: string, windowMs: number, limit: number, keyGenerator?: (req: any) => string }} opts
 */
export function createRateLimiter({ name, windowMs, limit, keyGenerator }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => isTest,
    ...(keyGenerator ? { keyGenerator } : {}),
    store: new RedisStore({
      prefix: `rl:${name}:`,
      sendCommand: (...args) => redis.call(...args),
    }),
    // If Redis is down, let traffic through rather than taking the site down; it is logged.
    passOnStoreError: true,
    handler: (_req, _res, next) => next(ApiError.tooMany()),
  });
}

export const globalRateLimit = createRateLimiter({
  name: 'global',
  windowMs: 60_000,
  limit: env.GLOBAL_RATE_LIMIT_PER_MIN,
});

const perUserOrIp = (req) => req.user?.id ?? ipKeyGenerator(req.ip ?? '');

export const limiters = {
  otp: createRateLimiter({ name: 'otp-ip', windowMs: 60 * 60_000, limit: 30 }),
  login: createRateLimiter({ name: 'login-ip', windowMs: 15 * 60_000, limit: 30 }),
  refresh: createRateLimiter({ name: 'refresh', windowMs: 60_000, limit: 30 }),
  passwordReset: createRateLimiter({ name: 'pwreset', windowMs: 60 * 60_000, limit: 10 }),
  search: createRateLimiter({ name: 'search', windowMs: 60_000, limit: 90 }),
  checkout: createRateLimiter({
    name: 'checkout',
    windowMs: 10 * 60_000,
    limit: 20,
    keyGenerator: perUserOrIp,
  }),
  booking: createRateLimiter({
    name: 'booking',
    windowMs: 10 * 60_000,
    limit: 20,
    keyGenerator: perUserOrIp,
  }),
  write: createRateLimiter({
    name: 'write',
    windowMs: 60_000,
    limit: 60,
    keyGenerator: perUserOrIp,
  }),
  support: createRateLimiter({ name: 'support', windowMs: 60 * 60_000, limit: 10 }),
  upload: createRateLimiter({
    name: 'upload',
    windowMs: 10 * 60_000,
    limit: 60,
    keyGenerator: perUserOrIp,
  }),
};
