import { deliveryService } from '#src/services/delivery.service.js';
import { codService } from '#src/services/cod.service.js';
import { serializeTask } from '#src/serializers/delivery.serializer.js';
import { ctx, ok, p, q } from './helpers.js';

/** Delivery executive (mobile) endpoints, all scoped to tasks assigned to the caller. */
export const deliveryController = {
  tasks: async (req, res) =>
    ok(res, (await deliveryService.listMine(req.user.id, q(req).scope)).map(serializeTask)),
  task: async (req, res) =>
    ok(res, serializeTask(await deliveryService.getMine(req.user.id, p(req).id))),
  start: async (req, res) =>
    ok(res, serializeTask(await deliveryService.start(req.user.id, p(req).id))),
  complete: async (req, res) =>
    ok(
      res,
      serializeTask(await deliveryService.complete(req.user.id, p(req).id, req.body, ctx(req))),
    ),
  fail: async (req, res) =>
    ok(res, serializeTask(await deliveryService.fail(req.user.id, p(req).id, req.body, ctx(req)))),
  wallet: async (req, res) => ok(res, await codService.wallet(req.user.id)),
  deposit: async (req, res) =>
    ok(res, await codService.submitDeposit(req.user.id, req.body, ctx(req)), 201),
};
