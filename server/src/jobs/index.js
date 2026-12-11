import { Worker } from 'bullmq';
import { bullConnection } from '#src/integrations/redis.js';
import { QUEUE } from './queues.js';
import { processNotification } from './notifications.worker.js';
import { processHoldExpiry } from './holdExpiry.worker.js';
import { processPayoutJob } from './payouts.worker.js';
import { processSchedulerJob, registerSchedules } from './scheduler.worker.js';

/** @type {Worker[]} */
let workers = [];

export async function startWorkers() {
  const make = (name, fn, concurrency = 5) => {
    const w = new Worker(name, fn, { connection: bullConnection(), concurrency });
    w.on('error', () => {});
    return w;
  };
  workers = [
    make(QUEUE.NOTIFICATIONS, processNotification, 10),
    make(QUEUE.HOLD_EXPIRY, processHoldExpiry, 5),
    make(QUEUE.PAYOUTS, processPayoutJob, 2),
    make(QUEUE.SCHEDULER, processSchedulerJob, 1),
  ];
  await registerSchedules();
}

export async function stopWorkers() {
  await Promise.allSettled(workers.map((w) => w.close()));
  workers = [];
}
