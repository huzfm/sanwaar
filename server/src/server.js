import { env } from '#src/config/env.js';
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
  const server = app.listen(env.PORT, env.HOST);
  server.keepAliveTimeout = 65_000; // longer than typical proxy idle timeouts
  server.headersTimeout = 66_000;

  let shuttingDown = false;
  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    const force = setTimeout(() => {
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    server.close(async (err) => {
      await stopWorkers();
      await Promise.allSettled([closeQueues(), db.$disconnect(), redis.quit()]);
      clearTimeout(force);
      process.exit(err ? 1 : 0);
    });
    server.closeIdleConnections();
  }

  process.on('SIGTERM', () => shutdown());
  process.on('SIGINT', () => shutdown());
}

// Unhandled rejections/exceptions (including a failed start) crash the process via Node defaults.
await main();
