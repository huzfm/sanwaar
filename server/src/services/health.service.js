import { healthModel } from '#src/models/health.model.js';
import { redis } from '#src/integrations/redis.js';

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);

async function check(fn) {
  const started = performance.now();
  try {
    await withTimeout(fn(), 2000);
    return { status: 'up', latencyMs: Math.round(performance.now() - started) };
  } catch {
    return { status: 'down' };
  }
}

export const healthService = {
  liveness: () => ({ status: 'ok', uptimeSec: Math.round(process.uptime()) }),

  async readiness() {
    const [database, cache] = await Promise.all([
      check(() => healthModel.pingDatabase()),
      check(() => redis.ping()),
    ]);
    const ready = database.status === 'up' && cache.status === 'up';
    return { ready, checks: { database, redis: cache } };
  },
};
