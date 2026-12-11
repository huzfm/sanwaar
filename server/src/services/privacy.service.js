import { dataRequestModel } from '#src/models/privacy.model.js';
import { db } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { logger } from '#src/utils/logger.js';
import { tokenService } from './token.service.js';
import { settingsService } from './settings.service.js';
import { auditService, AUDIT } from './audit.service.js';

/**
 * DPDP Act 2023 support: export, deletion (anonymisation), and retention clean-up.
 * Financial records (orders, invoices, ledger) are retained as required by tax law but
 * detached from personal identifiers.
 */
export const privacyService = {
  list: (args) => dataRequestModel.list(args),

  /** Anonymise a customer: remove identifiers, keep transactional records for statutory retention. */
  async anonymise(userId, ctx) {
    const active = await db.order.count({
      where: { customerId: userId, status: { in: ['CONFIRMED', 'IN_PROGRESS', 'DISPUTED'] } },
    });
    if (active) throw ApiError.conflict('Customer has active orders');
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          status: 'DELETED',
          firstName: null,
          lastName: null,
          phone: null,
          email: null,
          passwordHash: null,
          totpSecretEnc: null,
          deletedAt: new Date(),
          tokenVersion: { increment: 1 },
        },
      });
      await tx.address.updateMany({
        where: { userId },
        data: {
          name: 'Deleted user',
          phone: '0000000000',
          line1: 'removed',
          line2: null,
          landmark: null,
          deletedAt: new Date(),
        },
      });
      await tx.order.updateMany({
        where: { customerId: userId },
        data: { shippingAddress: { removed: true } },
      });
      await tx.wishlistItem.deleteMany({ where: { userId } });
      await tx.cart.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });
      await tx.dataRequest.updateMany({
        where: { userId, type: 'DELETION', status: 'PENDING' },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
    });
    await tokenService.revokeAllForUser(userId, 'account_deleted');
    await auditService.record({
      ...ctx,
      action: AUDIT.DATA_DELETION,
      entityType: 'user',
      entityId: userId,
      metadata: { completed: true },
    });
  },

  async decide(id, { approve, reason }, ctx) {
    const r = await dataRequestModel.findById(id);
    if (!r || r.status !== 'PENDING') throw ApiError.notFound('Request not found');
    if (approve && r.type === 'DELETION') await this.anonymise(r.userId, ctx);
    else
      await dataRequestModel.update(id, {
        status: approve ? 'COMPLETED' : 'REJECTED',
        reason: reason ?? r.reason,
        completedAt: new Date(),
      });
  },

  /** Retention job: process deletion requests past the grace period. */
  async processDueDeletions() {
    const { deletedAccountPurgeDays } = await settingsService.get('privacy');
    const due = await dataRequestModel.dueDeletions(
      new Date(Date.now() - deletedAccountPurgeDays * 86_400_000),
    );
    for (const r of due) {
      try {
        await this.anonymise(r.userId, { actorId: null, action: 'system' });
      } catch (err) {
        logger.warn({ requestId: r.id, err: err.message }, 'deletion deferred');
      }
    }
    return due.length;
  },
};
