import { ApiError } from '#src/utils/ApiError.js';
import { ERROR_CODES } from '#src/config/constants.js';
import { isProd } from '#src/config/env.js';
import { logger } from '#src/utils/logger.js';
import { sendError } from '#src/utils/response.js';
import { errorTracker } from '#src/integrations/errorTracker.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.path}`));
}

/** Map well-known library errors to safe API errors. */
function normalize(err) {
  if (err instanceof ApiError) return err;
  if (err?.type === 'entity.too.large') {
    return new ApiError(413, ERROR_CODES.PAYLOAD_TOO_LARGE, 'Request body too large');
  }
  if (err?.type === 'entity.parse.failed') return ApiError.badRequest('Malformed JSON body');
  // Prisma known request errors
  if (err?.code === 'P2002') return ApiError.conflict('Resource already exists');
  if (err?.code === 'P2025') return ApiError.notFound();
  return null;
}

export function errorHandler(err, req, res, _next) {
  const known = normalize(err);
  if (known) {
    if (known.status >= 500) logger.error({ err }, known.message);
    return sendError(res, known.status, {
      code: known.code,
      message: known.message,
      ...(known.details !== undefined ? { details: known.details } : {}),
    });
  }

  logger.error({ err, method: req.method, path: req.path }, 'unhandled error');
  errorTracker.capture(err, { requestId: req.id });
  return sendError(res, 500, {
    code: ERROR_CODES.INTERNAL,
    message: 'Something went wrong',
    // Stack traces only outside production.
    ...(isProd ? {} : { details: { message: err?.message, stack: err?.stack } }),
  });
}
