import { db } from '#src/models/db.js';
import { redis } from '#src/integrations/redis.js';
import { startWorkers, stopWorkers } from '#src/jobs/index.js';
import { closeQueues } from '#src/jobs/queues.js';

/** Standalone worker process (use with RUN_WORKERS=false on API instances). */
async function main() {
  await redis.ping();
  await db.$connect();
  await startWorkers();
  const stop = async () => {
    await stopWorkers();
    await Promise.allSettled([closeQueues(), db.$disconnect(), redis.quit()]);
    process.exit(0);
  };
  process.on('SIGTERM', () => stop());
  process.on('SIGINT', () => stop());
}

await main();
