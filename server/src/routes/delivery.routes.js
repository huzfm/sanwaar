import { Router } from 'express';
import { deliveryController as c } from '#src/controllers/delivery.controller.js';
import { authenticate } from '#src/middlewares/auth.js';
import { requirePermission } from '#src/middlewares/rbac.js';
import { validate } from '#src/middlewares/validate.js';
import { limiters } from '#src/middlewares/rateLimit.js';
import { P } from '#src/config/permissions.js';
import { opsSchemas as s } from '#src/validators/ops.validator.js';

/** Delivery executive routes. Services scope every task lookup to the assignee. */
const router = Router();
router.use(authenticate('ADMIN'), requirePermission(P.DELIVERY_TASK_READ_ASSIGNED));

router.get('/tasks', validate(s.taskList), c.tasks);
router.get('/tasks/:id', validate(s.taskId), c.task);
router.post(
  '/tasks/:id/start',
  requirePermission(P.DELIVERY_TASK_UPDATE_ASSIGNED),
  validate(s.taskId),
  c.start,
);
router.post(
  '/tasks/:id/complete',
  requirePermission(P.DELIVERY_TASK_UPDATE_ASSIGNED),
  limiters.write,
  validate(s.completeTask),
  c.complete,
);
router.post(
  '/tasks/:id/fail',
  requirePermission(P.DELIVERY_TASK_UPDATE_ASSIGNED),
  validate(s.failTask),
  c.fail,
);
router.get('/wallet', requirePermission(P.COD_COLLECT), c.wallet);
router.post('/cod-deposits', requirePermission(P.COD_COLLECT), validate(s.codDeposit), c.deposit);

export default router;
