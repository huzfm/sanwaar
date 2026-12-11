import { ACCOUNT, TXN, TXN2 } from '#src/config/ledger.js';
import { depositModel } from '#src/models/deposit.model.js';
import { transaction } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { applyBps, formatPaise } from '#src/utils/money.js';
import { decryptField, encryptField } from '#src/utils/crypto.js';
import { logger } from '#src/utils/logger.js';
import { ledgerService } from './ledger.service.js';
import { notificationService } from './notification.service.js';
import { riskService } from './risk.service.js';
import { auditService, AUDIT } from './audit.service.js';

const upiAad = (depositId) => `deposit_refund_upi:${depositId}`;

/** Ledger lines for a deposit settlement. Deductions go to the vendor minus Sanwaar's commission. */
function settlementLines(item, customerId, amount, deductions, refund) {
  const commission = applyBps(deductions, item.commissionBps);
  return {
    vendorShare: deductions - commission,
    lines: [
      { account: ACCOUNT.DEPOSIT_LIABILITY, dr: amount, orderItemId: item.id },
      {
        account: ACCOUNT.VENDOR_PAYABLE,
        ref: item.vendorId,
        cr: deductions - commission,
        orderItemId: item.id,
      },
      { account: ACCOUNT.COMMISSION_REVENUE, cr: commission, orderItemId: item.id },
      { account: ACCOUNT.CUSTOMER_RECEIVABLE, ref: customerId, cr: refund },
    ],
  };
}

export const depositService = {
  /**
   * Settle a rental deposit after return QC (inside the caller's transaction).
   * Deductions are capped at the deposit; any excess is flagged for follow-up rather than
   * silently charged. Online deposits are refunded via the gateway after commit; cash
   * deposits go to REFUND_PENDING for a manual bank/UPI refund.
   * @returns {Promise<() => Promise<void>>} after-commit hook
   */
  async settle(tx, item, { lateFeePaise, damageFeePaise, reason, actorId, lateDays = 0 }) {
    const deposit =
      item.deposit ?? (await tx.deposit.findUnique({ where: { orderItemId: item.id } }));
    if (!deposit || deposit.status !== 'HELD')
      throw ApiError.conflict('Deposit is not held for this item');
    const requested = lateFeePaise + damageFeePaise;
    const deductions = Math.min(requested, deposit.amountPaise);
    const refund = deposit.amountPaise - deductions;
    const { vendorShare, lines } = settlementLines(
      item,
      item.order.customerId,
      deposit.amountPaise,
      deductions,
      refund,
    );
    await ledgerService.post(tx, {
      txnType: TXN.DEPOSIT_SETTLEMENT,
      orderId: item.orderId,
      createdById: actorId,
      memo: reason,
      lines,
    });

    const onlineRefund = deposit.collectionMethod === 'ONLINE' && refund > 0;
    const status = refund === 0 ? 'FORFEITED' : onlineRefund ? 'REFUNDED' : 'REFUND_PENDING';
    const reasonText = [
      lateFeePaise
        ? `Late return (${lateDays} day${lateDays === 1 ? '' : 's'}): ${formatPaise(lateFeePaise)}`
        : null,
      damageFeePaise ? `Damage: ${formatPaise(damageFeePaise)}` : null,
      reason,
    ]
      .filter(Boolean)
      .join('. ');
    await tx.deposit.update({
      where: { id: deposit.id },
      data: {
        status,
        deductedPaise: deductions,
        lateFeePaise,
        damageFeePaise,
        deductionReason: reasonText || null,
        refundedPaise: onlineRefund ? refund : 0,
        refundMethod: onlineRefund ? 'GATEWAY' : refund ? 'MANUAL' : null,
        settledAt: new Date(),
      },
    });
    await tx.orderItem.update({
      where: { id: item.id },
      data: { lateFeePaise, damageFeePaise, vendorAdjustmentPaise: vendorShare },
    });

    return async () => {
      if (onlineRefund) {
        const { paymentService } = await import('./payment.service.js');
        const done = await paymentService
          .refundOrderAmount(item.orderId, refund, 'Security deposit refund', actorId)
          .catch((err) => {
            logger.error({ err, depositId: deposit.id }, 'deposit refund failed');
            return 0;
          });
        if (done < refund)
          await depositModel.update(deposit.id, {
            status: 'REFUND_PENDING',
            refundedPaise: done,
            refundMethod: 'MANUAL',
          });
      }
      if (requested > deposit.amountPaise)
        await riskService.flag(item.order.customerId, 'DEDUCTIONS_EXCEED_DEPOSIT', {
          orderItemId: item.id,
          requested,
          deposit: deposit.amountPaise,
        });
      await notificationService.notify({
        userId: item.order.customerId,
        template: 'DEPOSIT_SETTLED',
        data: {
          orderNumber: item.order.orderNumber,
          refund: formatPaise(refund),
          reason: reasonText || null,
        },
        channels: ['SMS', 'IN_APP'],
      });
      await auditService.record({
        actorId,
        action: AUDIT.DEPOSIT_SETTLED,
        entityType: 'deposit',
        entityId: deposit.id,
        metadata: { lateFeePaise, damageFeePaise, deductions, refund },
      });
    };
  },

  list: (args) => depositModel.list(args),

  async get(id) {
    const d = await depositModel.findById(id);
    if (!d) throw ApiError.notFound('Deposit not found');
    return {
      ...d,
      refundUpi: d.refundUpiEnc ? decryptField(d.refundUpiEnc, upiAad(d.id)) : null,
      refundUpiEnc: undefined,
    };
  },

  /** Customer gives a UPI id for a cash-deposit refund (stored encrypted). */
  async setRefundUpi(customerId, orderItemId, upiId) {
    const d = await depositModel.findByOrderItem(orderItemId);
    if (!d) throw ApiError.notFound('Deposit not found');
    const owner = await (
      await import('#src/models/db.js')
    ).db.order.findFirst({ where: { id: d.orderId, customerId }, select: { id: true } });
    if (!owner) throw ApiError.notFound('Deposit not found');
    if (!['HELD', 'REFUND_PENDING', 'PENDING'].includes(d.status))
      throw ApiError.conflict('This deposit has already been settled');
    await depositModel.update(d.id, { refundUpiEnc: encryptField(upiId, upiAad(d.id)) });
  },

  /** Admin records a manual (bank/UPI) refund for a cash-collected deposit. */
  async markManualRefund(id, { reference }, ctx) {
    const d = await depositModel.findById(id);
    if (!d) throw ApiError.notFound('Deposit not found');
    if (d.status !== 'REFUND_PENDING') throw ApiError.conflict('No manual refund is pending');
    const amount = d.amountPaise - d.deductedPaise - d.refundedPaise;
    await transaction(async (tx) => {
      const res = await depositModel.transition(
        id,
        ['REFUND_PENDING'],
        {
          status: d.deductedPaise ? 'PARTIALLY_REFUNDED' : 'REFUNDED',
          refundedPaise: d.refundedPaise + amount,
          refundReference: reference,
          refundMethod: 'MANUAL',
        },
        tx,
      );
      if (res.count === 0) throw ApiError.conflict('Already processed');
      await ledgerService.post(tx, {
        txnType: TXN2.DEPOSIT_REFUND_PAID,
        orderId: d.orderId,
        createdById: ctx.actorId,
        memo: `Manual deposit refund ${reference}`,
        lines: [
          { account: ACCOUNT.CUSTOMER_RECEIVABLE, ref: d.order.customerId, dr: amount },
          { account: ACCOUNT.BANK, cr: amount },
        ],
      });
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.DEPOSIT_SETTLED,
      entityType: 'deposit',
      entityId: id,
      metadata: { manualRefund: amount, reference },
    });
    return this.get(id);
  },

  /**
   * Admin override of deductions on a settled-but-not-yet-paid (REFUND_PENDING) or forfeited
   * deposit. Posts a correcting ledger entry for the difference. Reason is mandatory and audited.
   */
  async override(id, { lateFeePaise, damageFeePaise, reason }, ctx) {
    const d = await depositModel.findById(id);
    if (!d) throw ApiError.notFound('Deposit not found');
    if (!['REFUND_PENDING', 'FORFEITED'].includes(d.status))
      throw ApiError.conflict(
        'Only unpaid settlements can be overridden; refund the difference manually otherwise',
      );
    const item = d.orderItem;
    const newDeductions = Math.min(lateFeePaise + damageFeePaise, d.amountPaise);
    const delta = newDeductions - d.deductedPaise;
    if (delta === 0) return this.get(id);
    const commissionDelta = applyBps(Math.abs(delta), item.commissionBps);
    const vendorDelta = Math.abs(delta) - commissionDelta;
    await transaction(async (tx) => {
      // Positive delta: more deducted (customer gets less). Negative: customer gets more back.
      const toCustomer = delta > 0 ? { dr: delta } : { cr: -delta };
      const toVendor = delta > 0 ? { cr: vendorDelta } : { dr: vendorDelta };
      const toCommission = delta > 0 ? { cr: commissionDelta } : { dr: commissionDelta };
      await ledgerService.post(tx, {
        txnType: TXN.DEPOSIT_SETTLEMENT,
        orderId: d.orderId,
        createdById: ctx.actorId,
        memo: `Override: ${reason}`,
        lines: [
          { account: ACCOUNT.CUSTOMER_RECEIVABLE, ref: d.order.customerId, ...toCustomer },
          {
            account: ACCOUNT.VENDOR_PAYABLE,
            ref: item.vendorId,
            ...toVendor,
            orderItemId: item.id,
          },
          { account: ACCOUNT.COMMISSION_REVENUE, ...toCommission, orderItemId: item.id },
        ],
      });
      const refund = d.amountPaise - newDeductions;
      await tx.deposit.update({
        where: { id },
        data: {
          lateFeePaise,
          damageFeePaise,
          deductedPaise: newDeductions,
          status: refund > 0 ? 'REFUND_PENDING' : 'FORFEITED',
          overriddenById: ctx.actorId,
          overrideReason: reason,
        },
      });
      await tx.orderItem.update({
        where: { id: item.id },
        data: {
          lateFeePaise,
          damageFeePaise,
          vendorAdjustmentPaise: { increment: delta > 0 ? vendorDelta : -vendorDelta },
        },
      });
      await auditService.record(
        {
          ...ctx,
          action: AUDIT.DEPOSIT_OVERRIDE,
          entityType: 'deposit',
          entityId: id,
          metadata: { from: d.deductedPaise, to: newDeductions, reason },
        },
        tx,
      );
    });
    return this.get(id);
  },
};
