import { Router } from 'express';
import { healthController } from '#src/controllers/health.controller.js';
import { asyncHandler } from '#src/utils/asyncHandler.js';

const router = Router();
router.get('/health', healthController.health);
router.get('/ready', asyncHandler(healthController.ready));

export default router;
