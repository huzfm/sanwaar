import { createHash } from 'node:crypto';
import { idempotencyModel } from '#src/models/idempotency.model.js';
import { ApiError } from '#src/utils/ApiError.js';

const KEY_RE = /^[A-Za-z0-9_-]{8,128}$/;

/**
 * Require an Idempotency-Key header and replay the stored response for repeats.
 * Must run after authenticate (scoped per user) and validate (hashes the parsed body).
 * @param {string} scope
 */
export const idempotent = (scope) =>
  Object.assign(idempotentFor(scope), { openapi: { idempotency: true } });

const idempotentFor = (scope) => async (req, res, next) => {
  try {
    const key = req.get('idempotency-key');
    if (!key || !KEY_RE.test(key))
      throw ApiError.badRequest('A valid Idempotency-Key header is required');
    const requestHash = createHash('sha256')
      .update(JSON.stringify(req.body ?? {}))
      .digest('hex');
    const userId = req.user.id;

    const existing = await idempotencyModel.find(userId, scope, key);
    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new ApiError(
          422,
          'IDEMPOTENCY_MISMATCH',
          'This Idempotency-Key was used with a different request',
        );
      }
      if (existing.statusCode === null)
        throw ApiError.conflict('This request is already being processed');
      return res.status(existing.statusCode).json(existing.responseBody);
    }

    const record = await idempotencyModel
      .create({ userId, scope, key, requestHash })
      .catch((err) => {
        if (err?.code === 'P2002')
          throw ApiError.conflict('This request is already being processed');
        throw err;
      });
    req.idempotencyKey = key;

    const json = res.json.bind(res);
    res.json = (body) => {
      const status = res.statusCode;
      // Only cache definitive outcomes; let clients retry after server errors.
      const save =
        status < 500
          ? idempotencyModel.complete(record.id, status, body)
          : idempotencyModel.remove(record.id);
      save.catch(() => {});
      return json(body);
    };
    next();
  } catch (err) {
    next(err);
  }
};
