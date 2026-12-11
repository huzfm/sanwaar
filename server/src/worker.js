import { logger } from '#src/utils/logger.js';
import { db } from '#src/models/db.js';
import { redis } from '#src/integrations/redis.js';
import { startWorkers, stopWorkers } from '#src/jobs/index.js';
import { closeQueues } from '#src/jobs/queues.js';

/** Standalone worker process (use with RUN_WORKERS=false on API instances). */
async function main() {
  await redis.ping();
  await db.$connect();
  await startWorkers();
  const stop = async (signal) => {
    logger.info({ signal }, 'worker shutting down');
    await stopWorkers();
    await Promise.allSettled([closeQueues(), db.$disconnect(), redis.quit()]);
    process.exit(0);
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'worker failed to start');
  process.exit(1);
});
