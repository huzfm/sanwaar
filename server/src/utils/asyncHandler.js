/**
 * Express 5 already forwards rejected promises, but wrapping keeps intent explicit
 * and lets us attach behaviour (timing, tracing) in one place later.
 * @param {(req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => unknown} fn
 */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
