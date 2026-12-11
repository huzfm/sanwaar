import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { env } from '#src/config/env.js';

/**
 * Single Prisma client for the process. Model functions accept an optional transaction client
 * (`c`) so services can compose them inside `db.$transaction`.
 */
export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  log: env.LOG_LEVEL === 'debug' || env.LOG_LEVEL === 'trace' ? ['warn', 'error'] : ['error'],
});

/**
 * Run `fn` in a transaction (Serializable not required: overlap and stock guarantees come from
 * constraints and row locks).
 * @template T @param {(tx: any) => Promise<T>} fn
 */
export const transaction = (fn, opts = {}) => db.$transaction(fn, { timeout: 15_000, ...opts });
