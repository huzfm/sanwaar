import { env } from '#src/config/env.js';
import { logger } from '#src/utils/logger.js';
import { createApp } from '#src/app.js';
import { db } from '#src/models/db.js';
import { redis } from '#src/integrations/redis.js';
import { closeQueues } from '#src/jobs/queues.js';
import { startWorkers, stopWorkers } from '#src/jobs/index.js';

const SHUTDOWN_TIMEOUT_MS = 15_000;

async function main() {
  await redis.ping(); // fails fast if Redis is unreachable
  await db.$connect();

  // In-process workers for single-instance deploys; run `pnpm worker` separately when RUN_WORKERS=false.
  if (env.RUN_WORKERS) await startWorkers();

  const app = createApp();
  const server = app.listen(env.PORT, env.HOST, () => {
    logger.info(`API listening on http://${env.HOST}:${env.PORT} (${env.NODE_ENV})`);
  });
  server.keepAliveTimeout = 65_000; // longer than typical proxy idle timeouts
  server.headersTimeout = 66_000;

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');
    const force = setTimeout(() => {
      logger.error('forced shutdown after timeout');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    server.close(async (err) => {
      if (err) logger.error({ err }, 'error closing http server');
      await stopWorkers();
      await Promise.allSettled([closeQueues(), db.$disconnect(), redis.quit()]);
      clearTimeout(force);
      logger.info('shutdown complete');
      process.exit(err ? 1 : 0);
    });
    server.closeIdleConnections();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'unhandled rejection');
  process.exit(1);
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'uncaught exception');
  process.exit(1);
});

main().catch((err) => {
  logger.fatal({ err }, 'failed to start');
  process.exit(1);
});
