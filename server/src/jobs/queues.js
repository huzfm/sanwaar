import { Queue } from 'bullmq';
import { bullConnection } from '#src/integrations/redis.js';

/** Queue names used across the app. Workers live alongside in src/jobs/*.worker.js. */
export const QUEUE = Object.freeze({
  NOTIFICATIONS: 'notifications',
  PAYOUTS: 'payouts',
  HOLD_EXPIRY: 'hold-expiry',
  SCHEDULER: 'scheduler',
});

/** @type {Map<string, Queue>} */
const queues = new Map();

/** Lazily create queues so importing this module never opens connections. */
export function getQueue(/** @type {string} */ name) {
  if (!queues.has(name)) {
    queues.set(
      name,
      new Queue(name, {
        connection: bullConnection(),
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 1000,
          removeOnFail: 5000,
        },
      }),
    );
  }
  return /** @type {Queue} */ (queues.get(name));
}

export async function closeQueues() {
  await Promise.all([...queues.values()].map((q) => q.close()));
}
