import { ApiError } from '#src/utils/ApiError.js';

/**
 * Validate and replace req.body / req.query / req.params with the parsed (whitelisted) output.
 * Zod objects strip unknown keys by default, which blocks mass assignment.
 * @param {{ body?: import('zod').ZodType, query?: import('zod').ZodType, params?: import('zod').ZodType }} schemas
 */
/** `openapi` metadata lets scripts/openapi.js document request schemas from the real validators. */
export const validate = (schemas) => Object.assign(validateWith(schemas), { openapi: { schemas } });

const validateWith = (schemas) => (req, _res, next) => {
  const details = [];
  /** @type {Record<string, unknown>} */
  const parsed = {};
  for (const part of /** @type {const} */ (['params', 'query', 'body'])) {
    const schema = schemas[part];
    if (!schema) continue;
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) parsed[part] = result.data;
    else
      details.push(
        ...result.error.issues.map((i) => ({
          in: part,
          path: i.path.join('.'),
          message: i.message,
        })),
      );
  }
  if (details.length) return next(ApiError.validation(details));
  // Express 5 exposes req.query as a getter, so store parsed values on req.valid.
  req.valid = parsed;
  if (parsed.body !== undefined) req.body = parsed.body;
  next();
};
