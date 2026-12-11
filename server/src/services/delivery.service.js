import { ACCOUNT, TXN } from '#src/config/ledger.js';
import { deliveryTaskModel, codModel } from '#src/models/delivery.model.js';
import { userModel } from '#src/models/user.model.js';
import { transaction } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { addDays, toIstYmd } from '#src/utils/dates.js';
import { hmac, randomDigits, safeEqual } from '#src/utils/crypto.js';
import { formatPaise } from '#src/utils/money.js';
import { logger } from '#src/utils/logger.js';
import { getQueue, QUEUE } from '#src/jobs/queues.js';
import { transitionItem, syncOrderStatus } from './order.service.js';
import { settingsService } from './settings.service.js';
import { ledgerService } from './ledger.service.js';
import { uploadService } from './upload.service.js';
import { notificationService } from './notification.service.js';
import { riskService } from './risk.service.js';
import { auditService, AUDIT } from './audit.service.js';

const MAX_OTP_ATTEMPTS = 5;
const otpHash = (taskId, otp) => hmac(`delivery-otp:${taskId}:${otp}`);

const hubAddress = (city) => ({
  label: 'Sanwaar Hub',
  ...(city?.hubAddress ?? {
    line1: 'Sanwaar hub (address not configured)',
    city: city?.name ?? null,
  }),
});
const vendorPickupAddress = (vendor) => ({
  label: 'Pickup',
  contactName: vendor.contactName,
  phone: vendor.phone,
  ...(vendor.address ?? {}),
});
const customerAddress = (order) => ({ label: 'Customer', ...order.shippingAddress });

async function createTask(
  tx,
  { type, order, vendorId = null, items, from, to, scheduledFor, codAmountPaise = 0 },
) {
  if (!items.length) return null;
  const exists = await deliveryTaskModel.existsOpen(
    order.id,
    type,
    items.map((i) => i.id),
    tx,
  );
  if (exists) return exists;
  return tx.deliveryTask.create({
    data: {
      type,
      orderId: order.id,
      vendorId,
      fromAddress: from,
      toAddress: to,
      scheduledFor,
      codAmountPaise,
      items: { create: items.map((i) => ({ orderItemId: i.id })) },
    },
  });
}

export const deliveryService = {
  /** Vendor -> hub pickups, one per vendor. Rentals are scheduled at the start of the pre-rental buffer. */
  async createPickupTasks(tx, order) {
    const rental = await settingsService.get('rental');
    const city = await tx.city.findUnique({ where: { id: order.cityId } });
    const byVendor = new Map();
    for (const i of order.items) {
      if (i.status === 'CANCELLED') continue;
      byVendor.set(i.vendorId, [...(byVendor.get(i.vendorId) ?? []), i]);
    }
    for (const [vendorId, items] of byVendor) {
      const vendor = await tx.vendor.findUnique({ where: { id: vendorId } });
      const starts = items
        .filter((i) => i.rentStart)
        .map((i) => addDays(i.rentStart, -rental.bufferBeforeDays).getTime());
      const scheduledFor = starts.length
        ? new Date(Math.max(Date.now(), Math.min(...starts)))
        : new Date();
      await createTask(tx, {
        type: 'PICKUP_FROM_VENDOR',
        order,
        vendorId,
        items,
        from: vendorPickupAddress(vendor),
        to: hubAddress(city),
        scheduledFor,
      });
    }
  },

  /** Hub -> customer, once every live item of the order passed outbound QC. */
  async createDeliveryTaskIfReady(tx, orderId) {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: { include: { qcChecks: true } } },
    });
    const live = order.items.filter(
      (i) => !['CANCELLED', 'QC_FAILED', 'REFUNDED', 'RETURNED_TO_VENDOR'].includes(i.status),
    );
    if (!live.length) return null;
    const ready = live.every(
      (i) =>
        i.status === 'AT_HUB_QC' &&
        i.qcChecks.some((q) => q.stage === 'OUTBOUND' && q.result === 'PASS'),
    );
    if (!ready) return null;
    const city = await tx.city.findUnique({ where: { id: order.cityId } });
    const starts = live.filter((i) => i.rentStart).map((i) => addDays(i.rentStart, -1).getTime());
    const cashDue =
      order.paymentMethod === 'COD' ? Math.max(0, order.totalPaise - order.paidPaise) : 0;
    return createTask(tx, {
      type: 'DELIVER_TO_CUSTOMER',
      order,
      items: live,
      from: hubAddress(city),
      to: customerAddress(order),
      scheduledFor: starts.length
        ? new Date(Math.max(Date.now(), Math.min(...starts)))
        : new Date(),
      codAmountPaise: cashDue,
    });
  },

  /** Customer -> hub for rentals ending (job) or approved purchase returns. */
  async createReturnPickup(tx, order, items, scheduledFor) {
    const city = await tx.city.findUnique({ where: { id: order.cityId } });
    return createTask(tx, {
      type: 'RETURN_PICKUP',
      order,
      items,
      from: customerAddress(order),
      to: hubAddress(city),
      scheduledFor,
    });
  },

  /** Hub -> vendor after return QC or failed outbound QC. */
  async createReturnToVendor(tx, order, items) {
    const city = await tx.city.findUnique({ where: { id: order.cityId } });
    const byVendor = new Map();
    for (const i of items) byVendor.set(i.vendorId, [...(byVendor.get(i.vendorId) ?? []), i]);
    for (const [vendorId, list] of byVendor) {
      const vendor = await tx.vendor.findUnique({ where: { id: vendorId } });
      await createTask(tx, {
        type: 'RETURN_TO_VENDOR',
        order,
        vendorId,
        items: list,
        from: hubAddress(city),
        to: vendorPickupAddress(vendor),
        scheduledFor: new Date(),
      });
    }
  },

  // ─────────────── manager tools ───────────────

  list: (args) => deliveryTaskModel.list(args),

  async getAdmin(id) {
    const t = await deliveryTaskModel.findById(id);
    if (!t) throw ApiError.notFound('Task not found');
    return t;
  },

  async assign(taskId, { assigneeId, scheduledFor }, ctx) {
    const exec = await userModel.findById(assigneeId);
    if (!exec || exec.role !== 'DELIVERY_EXECUTIVE' || exec.status !== 'ACTIVE')
      throw ApiError.badRequest('Choose an active delivery executive');
    const res = await deliveryTaskModel.transition(taskId, ['UNASSIGNED', 'ASSIGNED'], {
      status: 'ASSIGNED',
      assigneeId,
      assignedById: ctx.actorId,
      ...(scheduledFor ? { scheduledFor: new Date(scheduledFor) } : {}),
    });
    if (res.count === 0) throw ApiError.conflict('This task can no longer be reassigned');
    const task = await deliveryTaskModel.findById(taskId);
    await auditService.record({
      ...ctx,
      action: AUDIT.TASK_ASSIGNED,
      entityType: 'delivery_task',
      entityId: taskId,
      metadata: { assigneeId },
    });
    await notificationService.notify({
      userId: assigneeId,
      template: 'TASK_ASSIGNED',
      data: {
        type: task.type.replace(/_/g, ' ').toLowerCase(),
        when: task.scheduledFor ? toIstYmd(task.scheduledFor) : 'asap',
      },
      channels: ['IN_APP'],
    });
    return task;
  },

  async cancelTask(taskId, ctx) {
    const res = await deliveryTaskModel.transition(taskId, ['UNASSIGNED', 'ASSIGNED'], {
      status: 'CANCELLED',
    });
    if (res.count === 0)
      throw ApiError.conflict('Only tasks that have not started can be cancelled');
    await auditService.record({
      ...ctx,
      action: 'delivery.task_cancelled',
      entityType: 'delivery_task',
      entityId: taskId,
    });
  },

  /** Re-create a delivery after a failed attempt. */
  async reschedule(orderId, ctx) {
    const task = await transaction((tx) => this.createDeliveryTaskIfReady(tx, orderId));
    if (!task) throw ApiError.conflict('The order is not ready for delivery');
    await auditService.record({
      ...ctx,
      action: 'delivery.rescheduled',
      entityType: 'order',
      entityId: orderId,
    });
    return task;
  },

  // ─────────────── executive actions (always scoped to the assignee) ───────────────

  listMine: (execId, scope) =>
    deliveryTaskModel.listForAssignee(
      execId,
      scope === 'done' ? ['COMPLETED', 'FAILED'] : ['ASSIGNED', 'IN_PROGRESS'],
    ),

  async getMine(execId, taskId) {
    const t = await deliveryTaskModel.findForAssignee(taskId, execId);
    if (!t) throw ApiError.notFound('Task not found');
    return t;
  },

  /** Start a task. For customer deliveries this generates the delivery OTP and texts it. */
  async start(execId, taskId) {
    const task = await this.getMine(execId, taskId);
    if (task.status !== 'ASSIGNED') throw ApiError.conflict('Task already started or closed');
    let otp = null;
    const order = await transaction(async (tx) => {
      const res = await tx.deliveryTask.updateMany({
        where: { id: taskId, assigneeId: execId, status: 'ASSIGNED' },
        data: { status: 'IN_PROGRESS', startedAt: new Date() },
      });
      if (res.count === 0) throw ApiError.conflict('Task already started');
      if (task.type === 'DELIVER_TO_CUSTOMER') {
        // OTP is required for COD deliveries (configurable) and for every rental/buy with value
        // at stake, so "delivered" can never be claimed without the customer present.
        const cod = await settingsService.get('cod');
        if (
          cod.requireDeliveryOtp ||
          task.codAmountPaise > 0 ||
          task.order.paymentMethod === 'ONLINE'
        ) {
          otp = randomDigits(4);
          await tx.deliveryTask.update({
            where: { id: taskId },
            data: { otpHash: otpHash(taskId, otp), otpAttempts: 0 },
          });
        }
        for (const x of task.items) {
          const item = await tx.orderItem.findUnique({ where: { id: x.orderItem.id } });
          if (item.status === 'AT_HUB_QC')
            await transitionItem(tx, item, 'OUT_FOR_DELIVERY', 'EXEC', { actorId: execId });
        }
        await syncOrderStatus(tx, task.orderId);
      }
      return tx.order.findUnique({ where: { id: task.orderId } });
    });
    if (otp) {
      await notificationService.notify({
        userId: order.customerId,
        template: 'OUT_FOR_DELIVERY',
        data: {
          orderNumber: order.orderNumber,
          otp,
          cod: task.codAmountPaise > 0 ? formatPaise(task.codAmountPaise) : null,
        },
        channels: ['SMS', 'IN_APP'],
      });
    }
    return this.getMine(execId, taskId);
  },

  /**
   * Complete a task. Customer deliveries require the OTP and, for COD, the exact cash amount;
   * collected cash is recorded against the executive in the COD ledger.
   */
  async complete(execId, taskId, { otp, codCollectedPaise, proofUploadIds = [], notes }, ctx) {
    const task = await this.getMine(execId, taskId);
    if (task.status !== 'IN_PROGRESS') throw ApiError.conflict('Start the task first');
    const proofs = proofUploadIds.length
      ? await uploadService.claim(execId, proofUploadIds, 'DELIVERY_PROOF')
      : [];
    if (task.type === 'DELIVER_TO_CUSTOMER' && !proofs.length)
      throw ApiError.badRequest('Add a photo as proof of delivery');

    if (task.type === 'DELIVER_TO_CUSTOMER' && task.otpHash) {
      if (task.otpAttempts >= MAX_OTP_ATTEMPTS)
        throw ApiError.forbidden('Too many wrong OTP attempts. Contact your manager.');
      if (!otp || !safeEqual(task.otpHash, otpHash(taskId, String(otp)))) {
        await deliveryTaskModel.update(taskId, { otpAttempts: { increment: 1 } });
        throw ApiError.badRequest('Incorrect delivery OTP');
      }
    }
    if (
      task.type === 'DELIVER_TO_CUSTOMER' &&
      task.codAmountPaise > 0 &&
      codCollectedPaise !== task.codAmountPaise
    ) {
      throw ApiError.badRequest(
        `Collect exactly ${formatPaise(task.codAmountPaise)} before completing`,
      );
    }

    const releaseItems = [];
    const result = await transaction(async (tx) => {
      const res = await tx.deliveryTask.updateMany({
        where: { id: taskId, assigneeId: execId, status: 'IN_PROGRESS' },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          proofKeys: proofs.map((p) => p.finalKey),
          notes: notes ?? null,
          otpHash: null,
        },
      });
      if (res.count === 0) throw ApiError.conflict('Task already completed');
      if (proofs.length)
        await tx.upload.updateMany({
          where: { id: { in: proofs.map((p) => p.id) } },
          data: { status: 'ATTACHED' },
        });
      const order = await tx.order.findUnique({ where: { id: task.orderId } });
      const items = await tx.orderItem.findMany({
        where: { id: { in: task.items.map((x) => x.orderItem.id) } },
      });
      const returns = await settingsService.get('returns');

      switch (task.type) {
        case 'PICKUP_FROM_VENDOR':
          for (const item of items) {
            if (item.status !== 'CONFIRMED') continue;
            await transitionItem(tx, item, 'PICKED_FROM_VENDOR', 'EXEC', { actorId: execId });
            await transitionItem(tx, item, 'AT_HUB_QC', 'EXEC', {
              actorId: execId,
              note: 'Arrived at hub',
            });
          }
          break;
        case 'DELIVER_TO_CUSTOMER': {
          if (task.codAmountPaise > 0) {
            await codModel.createCollection(
              { orderId: order.id, taskId, executiveId: execId, amountPaise: task.codAmountPaise },
              tx,
            );
            await ledgerService.post(tx, {
              txnType: TXN.ORDER_COD_COLLECTION,
              orderId: order.id,
              createdById: execId,
              lines: [
                { account: ACCOUNT.CASH_WITH_EXECUTIVE, ref: execId, dr: task.codAmountPaise },
                {
                  account: ACCOUNT.CUSTOMER_RECEIVABLE,
                  ref: order.customerId,
                  cr: task.codAmountPaise,
                },
              ],
            });
            const paid = order.paidPaise + task.codAmountPaise;
            await tx.order.update({
              where: { id: order.id },
              data: {
                paidPaise: paid,
                paymentStatus: paid >= order.totalPaise ? 'PAID' : 'PARTIALLY_PAID',
              },
            });
            await tx.deposit.updateMany({
              where: { orderId: order.id, collectionMethod: 'COD', status: 'PENDING' },
              data: { status: 'HELD', heldAt: new Date() },
            });
          }
          for (const item of items) {
            if (item.status !== 'OUT_FOR_DELIVERY') continue;
            await transitionItem(tx, item, 'DELIVERED', 'EXEC', {
              actorId: execId,
              data: {
                deliveredAt: new Date(),
                ...(item.mode === 'BUY'
                  ? {
                      returnWindowEndsAt: addDays(
                        new Date(),
                        returns.allowBuyReturns ? returns.buyReturnWindowDays : 0,
                      ),
                    }
                  : {}),
              },
            });
            if (item.mode === 'RENT') releaseItems.push(item.id);
          }
          break;
        }
        case 'RETURN_PICKUP':
          for (const item of items) {
            if (!['RETURN_SCHEDULED', 'RETURN_APPROVED'].includes(item.status)) continue;
            await transitionItem(tx, item, 'PICKED_UP', 'EXEC', {
              actorId: execId,
              data: { returnedAt: new Date() },
            });
            await transitionItem(tx, item, 'RETURN_QC', 'EXEC', {
              actorId: execId,
              note: 'Arrived at hub',
            });
          }
          break;
        case 'RETURN_TO_VENDOR':
          for (const item of items) {
            if (!['RETURN_QC', 'QC_FAILED'].includes(item.status)) continue;
            await transitionItem(tx, item, 'RETURNED_TO_VENDOR', 'EXEC', { actorId: execId });
            const refunded =
              item.mode === 'BUY' ||
              (await tx.qcCheck.count({
                where: { orderItemId: item.id, stage: 'OUTBOUND', result: 'FAIL' },
              })) > 0;
            await transitionItem(tx, item, refunded ? 'REFUNDED' : 'COMPLETED', 'EXEC', {
              actorId: execId,
            });
            await tx.rentalBlock.updateMany({
              where: { orderItemId: item.id, status: 'ACTIVE' },
              data: { status: 'RELEASED' },
            });
            if (item.mode === 'BUY')
              await tx.inventoryItem.update({
                where: { id: item.inventoryItemId },
                data: { status: 'AVAILABLE', reservedOrderId: null },
              });
          }
          break;
      }
      await syncOrderStatus(tx, order.id);
      return order;
    });

    await auditService.record({
      ...ctx,
      action: 'delivery.task_completed',
      entityType: 'delivery_task',
      entityId: taskId,
      metadata: { type: task.type, cod: codCollectedPaise ?? 0 },
    });
    if (task.type === 'DELIVER_TO_CUSTOMER') {
      await notificationService.notify({
        userId: result.customerId,
        template: 'DELIVERED',
        data: { orderNumber: result.orderNumber },
        channels: ['SMS', 'IN_APP'],
      });
      if (releaseItems.length)
        await getQueue(QUEUE.PAYOUTS).add('release-transfers', { orderItemIds: releaseItems });
      const { invoiceService } = await import('./invoice.service.js');
      await invoiceService
        .generateForOrder(result.id)
        .catch((err) => logger.error({ err }, 'invoice generation failed'));
    }
    return this.getMine(execId, taskId);
  },

  /** Failed attempt. Items go back to the hub; a manager reschedules. */
  async fail(execId, taskId, { reason, customerRefused }, ctx) {
    const task = await this.getMine(execId, taskId);
    if (!['ASSIGNED', 'IN_PROGRESS'].includes(task.status))
      throw ApiError.conflict('Task is already closed');
    const order = await transaction(async (tx) => {
      await tx.deliveryTask.update({
        where: { id: taskId },
        data: { status: 'FAILED', failureReason: reason, completedAt: new Date(), otpHash: null },
      });
      if (task.type === 'DELIVER_TO_CUSTOMER') {
        for (const x of task.items) {
          const item = await tx.orderItem.findUnique({ where: { id: x.orderItem.id } });
          if (item.status === 'OUT_FOR_DELIVERY')
            await transitionItem(tx, item, 'AT_HUB_QC', 'EXEC', {
              actorId: execId,
              note: `Delivery failed: ${reason}`,
            });
        }
        await syncOrderStatus(tx, task.orderId);
      }
      return tx.order.findUnique({ where: { id: task.orderId } });
    });
    if (customerRefused && order.paymentMethod === 'COD')
      await riskService.flagCodRefused(order.customerId, order.id);
    await auditService.record({
      ...ctx,
      action: 'delivery.task_failed',
      entityType: 'delivery_task',
      entityId: taskId,
      metadata: { reason, customerRefused: Boolean(customerRefused) },
    });
    return this.getMine(execId, taskId);
  },

  /** Proof photos for managers (private bucket, short-lived signed URLs). */
  async proofUrls(taskId) {
    const t = await this.getAdmin(taskId);
    return Promise.all((t.proofKeys ?? []).map((k) => uploadService.signedUrl(k, 300)));
  },
};
