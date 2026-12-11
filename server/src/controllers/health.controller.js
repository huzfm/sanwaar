import { healthService } from '#src/services/health.service.js';
import { sendError, sendSuccess } from '#src/utils/response.js';
import { ERROR_CODES } from '#src/config/constants.js';

export const healthController = {
  health: (_req, res) => sendSuccess(res, healthService.liveness()),

  async ready(_req, res) {
    const result = await healthService.readiness();
    if (result.ready) return sendSuccess(res, result);
    return sendError(res, 503, {
      code: ERROR_CODES.SERVICE_UNAVAILABLE,
      message: 'Dependencies unavailable',
      details: result.checks,
    });
  },
};
