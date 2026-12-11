import { riskFlagModel } from '#src/models/risk.model.js';
import { orderModel } from '#src/models/order.model.js';
import { paymentModel } from '#src/models/payment.model.js';
import { userModel } from '#src/models/user.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { settingsService } from './settings.service.js';
import { auditService, AUDIT } from './audit.service.js';

const DAY = 86_400_000;

/** Basic anomaly flags (reviewed by ops) and COD blocklist. */
export const riskService = {
  async flag(userId, type, details) {
    if (await riskFlagModel.openOfType(userId, type)) return;
    await riskFlagModel.create({ userId, type, details });
    const risk = await settingsService.get('risk');
    if (risk.autoBlockCodOnFlags) await userModel.update(userId, { codBlocked: true });
  },

  async checkFailedPayments(userId) {
    const risk = await settingsService.get('risk');
    const n = await paymentModel.countFailedSince(userId, new Date(Date.now() - DAY));
    if (n >= risk.maxFailedPaymentsPerDay)
      await this.flag(userId, 'MANY_FAILED_PAYMENTS', { last24h: n });
  },

  async checkCancellations(userId) {
    const risk = await settingsService.get('risk');
    const n = await orderModel.countRecentCancellations(userId, new Date(Date.now() - 30 * DAY));
    if (n >= risk.maxCancellationsPer30Days)
      await this.flag(userId, 'MANY_CANCELLATIONS', { last30d: n });
  },

  async flagCodRefused(userId, orderId) {
    await this.flag(userId, 'COD_REFUSED_AT_DOOR', { orderId });
  },

  list: (args) => riskFlagModel.list(args),

  async resolve(id, ctx) {
    const f = await riskFlagModel.resolve(id, ctx.actorId).catch(() => null);
    if (!f) throw ApiError.notFound('Flag not found');
    await auditService.record({
      ...ctx,
      action: AUDIT.RISK_RESOLVED,
      entityType: 'risk_flag',
      entityId: id,
    });
    return f;
  },

  async setCodBlocked(userId, blocked, ctx) {
    const u = await userModel.findById(userId);
    if (!u || u.role !== 'CUSTOMER') throw ApiError.notFound('Customer not found');
    await userModel.update(userId, { codBlocked: blocked });
    await auditService.record({
      ...ctx,
      action: AUDIT.COD_BLOCK,
      entityType: 'user',
      entityId: userId,
      metadata: { blocked },
    });
  },
};
