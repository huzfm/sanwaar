import { ERROR_CODES } from '#src/config/constants.js';

/** Operational error with an HTTP status and a stable machine-readable code. */
export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message safe to show to clients
   * @param {unknown} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.expose = true;
  }

  static badRequest(message = 'Bad request', details) {
    return new ApiError(400, ERROR_CODES.BAD_REQUEST, message, details);
  }
  static validation(details) {
    return new ApiError(422, ERROR_CODES.VALIDATION_ERROR, 'Validation failed', details);
  }
  static unauthenticated(message = 'Authentication required') {
    return new ApiError(401, ERROR_CODES.UNAUTHENTICATED, message);
  }
  static forbidden(message = 'You do not have access to this resource') {
    return new ApiError(403, ERROR_CODES.FORBIDDEN, message);
  }
  /** Use for missing AND not-owned resources so IDs cannot be probed. */
  static notFound(message = 'Resource not found') {
    return new ApiError(404, ERROR_CODES.NOT_FOUND, message);
  }
  static conflict(message = 'Conflict', details) {
    return new ApiError(409, ERROR_CODES.CONFLICT, message, details);
  }
  static tooMany(message = 'Too many requests, please try again later') {
    return new ApiError(429, ERROR_CODES.RATE_LIMITED, message);
  }
  static unavailable(message = 'Service temporarily unavailable') {
    return new ApiError(503, ERROR_CODES.SERVICE_UNAVAILABLE, message);
  }
}
