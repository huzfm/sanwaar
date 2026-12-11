import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import hpp from 'hpp';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';

import { env } from '#src/config/env.js';
import { API_PREFIX } from '#src/config/constants.js';
import { logger } from '#src/utils/logger.js';
import { requestId } from '#src/middlewares/requestId.js';
import { globalRateLimit } from '#src/middlewares/rateLimit.js';
import { errorHandler, notFound } from '#src/middlewares/error.js';
import { ApiError } from '#src/utils/ApiError.js';
import { verifyCsrf } from '#src/middlewares/csrf.js';
import { rawUpload } from '#src/middlewares/upload.js';
import { uploadController } from '#src/controllers/upload.controller.js';
import webhookRoutes from '#src/routes/webhook.routes.js';
import { mountDocs } from '#src/docs.js';
import path from 'node:path';
import healthRoutes from '#src/routes/health.routes.js';
import apiRoutes from '#src/routes/index.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.set('query parser', 'simple'); // no nested objects from query strings

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      serializers: {
        // Log path only; query strings may carry search terms but never secrets by design.
        req: (req) => ({ id: req.id, method: req.method, url: req.url.split('?')[0] }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );

  // Health checks before CORS/rate limiting so orchestrators can always reach them.
  app.use(healthRoutes);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  const allowedOrigins = new Set([env.WEB_ORIGIN, env.ADMIN_ORIGIN, ...env.EXTRA_CORS_ORIGINS]);
  app.use(
    cors({
      origin(origin, cb) {
        // Non-browser clients (no Origin header) are allowed; browsers must be on the allowlist.
        if (!origin || allowedOrigins.has(origin)) return cb(null, true);
        return cb(ApiError.forbidden('Origin not allowed'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Idempotency-Key', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id'],
      maxAge: 600,
    }),
  );

  app.use(globalRateLimit);
  app.use(compression());

  // Raw-body endpoints authenticated by signature/token (mounted before JSON parsing and CSRF).
  app.use(`${API_PREFIX}/payments/webhooks`, webhookRoutes);
  if (env.STORAGE_DRIVER === 'local') {
    app.put(`${API_PREFIX}/uploads/local/:token`, rawUpload, uploadController.localPut);
    app.get(`${API_PREFIX}/files/private/:token`, uploadController.localRead);
    app.use(
      '/static',
      express.static(path.resolve(env.LOCAL_STORAGE_DIR, 'public'), {
        immutable: true,
        maxAge: '365d',
        index: false,
        dotfiles: 'deny',
      }),
    );
  }
  mountDocs(app);

  app.use(express.json({ limit: env.JSON_BODY_LIMIT }));
  app.use(express.urlencoded({ extended: false, limit: env.JSON_BODY_LIMIT }));
  app.use(cookieParser());
  app.use(hpp());

  app.use(API_PREFIX, verifyCsrf, apiRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
