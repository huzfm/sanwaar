import { transaction } from '#src/models/db.js';
import { qcModel } from '#src/models/delivery.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { daysBetweenCeil } from '#src/utils/dates.js';
import { gateway } from '#src/integrations/payments/index.js';
import { logger } from '#src/utils/logger.js';
import { orderService, transitionItem, syncOrderStatus } from './order.service.js';
import { deliveryService } from './delivery.service.js';
import { depositService } from './deposit.service.js';
import { uploadService } from './upload.service.js';
import { settingsService } from './settings.service.js';
import { pricing } from './pricing.service.js';
import { auditService, AUDIT } from './audit.service.js';

async function loadItem(tx, itemId) {
  const item = await tx.orderItem.findUnique({
    where: { id: itemId },
    include: { order: true, product: true, deposit: true },
  });
  if (!item) throw ApiError.notFound('Item not found');
  return item;
}

/** Hub quality checks (outbound before delivery, and on return). Managers/admins only. */
export const qcService = {
  history: (itemId) => qcModel.listForItem(itemId),

  async outbound(itemId, { result, notes, checklist, photoUploadIds = [] }, ctx) {
    const photos = photoUploadIds.length
      ? await uploadService.claim(ctx.actorId, photoUploadIds, 'QC_PHOTO')
      : [];
    let refundOnline = 0;
    let orderId;
    let transferToReverse = null;
    await transaction(async (tx) => {
      const item = await loadItem(tx, itemId);
      orderId = item.orderId;
      if (item.status !== 'AT_HUB_QC') throw ApiError.conflict('Item is not waiting for hub QC');
      await qcModel.create(
        {
          orderItemId: itemId,
          stage: 'OUTBOUND',
          result,
          notes: notes ?? null,
          checklist: checklist ?? undefined,
          photoKeys: photos.map((p) => p.finalKey),
          checkedById: ctx.actorId,
        },
        tx,
      );
      if (photos.length)
        await tx.upload.updateMany({
          where: { id: { in: photos.map((p) => p.id) } },
          data: { status: 'ATTACHED' },
        });
      if (result === 'PASS') {
        await deliveryService.createDeliveryTaskIfReady(tx, item.orderId);
      } else {
        await transitionItem(tx, item, 'QC_FAILED', 'OPS', { actorId: ctx.actorId, note: notes });
        await tx.rentalBlock.updateMany({
          where: { orderItemId: itemId, status: { in: ['HELD', 'ACTIVE'] } },
          data: { status: 'RELEASED' },
        });
        const r = await orderService.refundItem(tx, item, {
          reason: `Quality check failed: ${notes ?? ''}`.trim(),
          actorId: ctx.actorId,
        });
        refundOnline = r.refundOnlinePaise;
        if (item.razorpayTransferId)
          transferToReverse = { id: item.razorpayTransferId, amount: item.vendorPayablePaise };
        await tx.orderItem.update({ where: { id: itemId }, data: { razorpayTransferId: null } });
        await deliveryService.createReturnToVendor(tx, item.order, [item]);
        // Remaining items may now be ready to ship.
        await deliveryService.createDeliveryTaskIfReady(tx, item.orderId);
      }
      await syncOrderStatus(tx, item.orderId);
    });
    if (transferToReverse)
      await gateway
        .reverseTransfer(transferToReverse.id, transferToReverse.amount)
        .catch((err) => logger.error({ err }, 'transfer reversal failed'));
    if (refundOnline > 0) {
      const { paymentService } = await import('./payment.service.js');
      await paymentService.refundOrderAmount(
        orderId,
        refundOnline,
        'Item failed quality check',
        ctx.actorId,
      );
    }
    await auditService.record({
      ...ctx,
      action: 'qc.outbound',
      entityType: 'order_item',
      entityId: itemId,
      metadata: { result },
    });
  },

  /**
   * Return QC. Rentals: late fee is computed here on the server from the pickup time and the
   * rental end; damage fee comes from the inspector. The deposit is then settled.
   * Purchases: a passed check refunds the item.
   */
  async returned(
    itemId,
    { result, notes, checklist, damageFeePaise = 0, dispute = false, photoUploadIds = [] },
    ctx,
  ) {
    const photos = photoUploadIds.length
      ? await uploadService.claim(ctx.actorId, photoUploadIds, 'QC_PHOTO')
      : [];
    const rental = await settingsService.get('rental');
    let afterCommit = null;
    let refundOnline = 0;
    let orderId;
    await transaction(async (tx) => {
      const item = await loadItem(tx, itemId);
      orderId = item.orderId;
      if (item.status !== 'RETURN_QC') throw ApiError.conflict('Item is not waiting for return QC');
      await qcModel.create(
        {
          orderItemId: itemId,
          stage: 'RETURN',
          result,
          notes: notes ?? null,
          checklist: checklist ?? undefined,
          photoKeys: photos.map((p) => p.finalKey),
          damageFeePaise,
          checkedById: ctx.actorId,
        },
        tx,
      );
      if (photos.length)
        await tx.upload.updateMany({
          where: { id: { in: photos.map((p) => p.id) } },
          data: { status: 'ATTACHED' },
        });

      if (dispute) {
        await transitionItem(tx, item, 'DISPUTED', 'OPS', {
          actorId: ctx.actorId,
          note: notes,
          data: { disputeReason: notes ?? 'Return QC dispute' },
        });
      } else if (item.mode === 'RENT') {
        const lateDays =
          item.rentEnd && item.returnedAt ? daysBetweenCeil(item.rentEnd, item.returnedAt) : 0;
        const lateFeePaise = pricing.lateFee(item.product, lateDays, rental);
        afterCommit = await depositService.settle(tx, item, {
          lateFeePaise,
          damageFeePaise: result === 'FAIL' ? damageFeePaise : 0,
          reason: notes,
          actorId: ctx.actorId,
          lateDays,
        });
        await deliveryService.createReturnToVendor(tx, item.order, [item]);
      } else if (result === 'PASS') {
        const r = await orderService.refundItem(tx, item, {
          reason: 'Return accepted',
          actorId: ctx.actorId,
          includeDeposit: false,
        });
        refundOnline = r.refundOnlinePaise;
        await deliveryService.createReturnToVendor(tx, item.order, [item]);
      } else {
        await transitionItem(tx, item, 'DISPUTED', 'OPS', {
          actorId: ctx.actorId,
          note: notes,
          data: { disputeReason: notes ?? 'Return failed QC' },
        });
      }
      await syncOrderStatus(tx, item.orderId);
    });
    if (afterCommit) await afterCommit();
    if (refundOnline > 0) {
      const { paymentService } = await import('./payment.service.js');
      const refunded = await paymentService.refundOrderAmount(
        orderId,
        refundOnline,
        'Purchase return refund',
        ctx.actorId,
      );
      if (refunded < refundOnline)
        logger.warn(
          { orderId, refundOnline, refunded },
          'part of a return refund must be paid manually (COD order)',
        );
    }
    await auditService.record({
      ...ctx,
      action: 'qc.return',
      entityType: 'order_item',
      entityId: itemId,
      metadata: { result, damageFeePaise, dispute },
    });
  },

  /** Manager resolves a dispute: re-open return QC (rentals) or complete/refund (purchases). */
  async resolveDispute(itemId, { resolution, note }, ctx) {
    let refundOnline = 0;
    let orderId;
    await transaction(async (tx) => {
      const item = await loadItem(tx, itemId);
      orderId = item.orderId;
      if (item.status !== 'DISPUTED') throw ApiError.conflict('Item is not disputed');
      if (resolution === 'REOPEN_QC')
        await transitionItem(tx, item, 'RETURN_QC', 'OPS', { actorId: ctx.actorId, note });
      else if (resolution === 'COMPLETE')
        await transitionItem(tx, item, 'COMPLETED', 'OPS', { actorId: ctx.actorId, note });
      else if (resolution === 'REFUND') {
        const r = await orderService.refundItem(tx, item, {
          reason: `Dispute resolved: ${note ?? ''}`.trim(),
          actorId: ctx.actorId,
          includeDeposit: item.mode === 'RENT',
        });
        refundOnline = r.refundOnlinePaise;
        await transitionItem(tx, item, 'REFUNDED', 'OPS', { actorId: ctx.actorId, note });
      }
      await syncOrderStatus(tx, item.orderId);
    });
    if (refundOnline > 0) {
      const { paymentService } = await import('./payment.service.js');
      await paymentService.refundOrderAmount(orderId, refundOnline, 'Dispute refund', ctx.actorId);
    }
    await auditService.record({
      ...ctx,
      action: 'dispute.resolved',
      entityType: 'order_item',
      entityId: itemId,
      metadata: { resolution, note },
    });
  },

  /** Approve or reject a purchase return request. */
  async decideReturn(itemId, { approve, note, pickupDate }, ctx) {
    await transaction(async (tx) => {
      const item = await loadItem(tx, itemId);
      if (item.status !== 'RETURN_REQUESTED') throw ApiError.conflict('No pending return request');
      if (approve) {
        await transitionItem(tx, item, 'RETURN_APPROVED', 'OPS', { actorId: ctx.actorId, note });
        await deliveryService.createReturnPickup(
          tx,
          item.order,
          [item],
          pickupDate ? new Date(pickupDate) : new Date(),
        );
      } else {
        await transitionItem(tx, item, 'DELIVERED', 'OPS', {
          actorId: ctx.actorId,
          note: `Return rejected: ${note ?? ''}`,
        });
      }
      await syncOrderStatus(tx, item.orderId);
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.ORDER_STATUS,
      entityType: 'order_item',
      entityId: itemId,
      metadata: { returnApproved: approve, note },
    });
  },

  async photoUrls(itemId) {
    const checks = await qcModel.listForItem(itemId);
    return Promise.all(
      checks.map(async (c) => ({
        ...c,
        photos: await Promise.all((c.photoKeys ?? []).map((k) => uploadService.signedUrl(k))),
      })),
    );
  },
};
