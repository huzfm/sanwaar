/**
 * Uniform JSON envelope: { success, data, error }.
 * @param {import('express').Response} res
 * @param {unknown} data
 * @param {number} [status]
 * @param {Record<string, unknown>} [meta] pagination etc.
 */
export function sendSuccess(res, data, status = 200, meta) {
  return res.status(status).json({ success: true, data, ...(meta ? { meta } : {}), error: null });
}

/**
 * @param {import('express').Response} res
 * @param {number} status
 * @param {{ code: string, message: string, details?: unknown }} error
 */
export function sendError(res, status, error) {
  return res.status(status).json({ success: false, data: null, error });
}
