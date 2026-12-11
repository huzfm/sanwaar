import { Redis } from 'ioredis';
import { env } from '#src/config/env.js';

/** Shared Redis connection for rate limiting, locks and caching. */
export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  connectTimeout: 5000,
});

redis.on('error', () => {});

/**
 * BullMQ needs its own connections (blocking commands, maxRetriesPerRequest = null).
 * Pass this to Queue/Worker constructors rather than reusing `redis`.
 */
export const bullConnection = () => ({ url: env.REDIS_URL, maxRetriesPerRequest: null });
