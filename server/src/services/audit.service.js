import { auditModel } from '#src/models/audit.model.js';
import { logger } from '#src/utils/logger.js';

/** Common audit actions (free-form strings are allowed, these keep naming consistent). */
export const AUDIT = Object.freeze({
  LOGIN_SUCCESS: 'auth.login.success',
  LOGIN_FAILED: 'auth.login.failed',
  LOGIN_LOCKED: 'auth.login.locked',
  LOGOUT: 'auth.logout',
  TOKEN_REUSE: 'auth.refresh.reuse_detected',
  PASSWORD_CHANGED: 'auth.password.changed',
  PASSWORD_RESET: 'auth.password.reset',
  TOTP_ENABLED: 'auth.totp.enabled',
  TOTP_RESET: 'auth.totp.reset',
  SESSIONS_REVOKED: 'auth.sessions.revoked',
  STAFF_CREATED: 'staff.created',
  STAFF_UPDATED: 'staff.updated',
  ROLE_CHANGED: 'staff.role_changed',
  VENDOR_STATUS: 'vendor.status_changed',
  KYC_REVIEWED: 'vendor.kyc_reviewed',
  KYC_VIEWED: 'vendor.kyc_viewed',
  PRODUCT_SUBMITTED: 'product.submitted',
  PRODUCT_DECISION: 'product.review_decision',
  PRODUCT_PRICE_CHANGED: 'product.price_changed',
  PRODUCT_STATUS: 'product.status_changed',
  ORDER_STATUS: 'order.status_changed',
  ORDER_CANCELLED: 'order.cancelled',
  REFUND_ISSUED: 'payment.refund_issued',
  DEPOSIT_SETTLED: 'deposit.settled',
  DEPOSIT_OVERRIDE: 'deposit.override',
  PAYOUT_CREATED: 'payout.created',
  PAYOUT_STATUS: 'payout.status_changed',
  COD_RECONCILED: 'cod.reconciled',
  TASK_ASSIGNED: 'delivery.task_assigned',
  SETTINGS_CHANGED: 'settings.changed',
  CITY_CHANGED: 'city.changed',
  DATA_EXPORT: 'data.export',
  DATA_DELETION: 'data.deletion',
  RISK_RESOLVED: 'risk.resolved',
  COD_BLOCK: 'risk.cod_block_changed',
  ARTIST_CHANGED: 'artist.changed',
  BOOKING_STATUS: 'artist_booking.status_changed',
  REVIEW_MODERATED: 'review.moderated',
});

export const auditService = {
  /**
   * Append-only audit record. Never put secrets or full PII in metadata.
   * @param {{ actorId?: string|null, actorRole?: string|null, action: string, entityType?: string, entityId?: string,
   *           metadata?: Record<string, unknown>, ip?: string, userAgent?: string|null, requestId?: string }} entry
   * @param {any} [tx]
   */
  async record(entry, tx) {
    try {
      await auditModel.create(
        {
          actorId: entry.actorId ?? null,
          actorRole: entry.actorRole ?? null,
          action: entry.action,
          entityType: entry.entityType ?? null,
          entityId: entry.entityId ? String(entry.entityId) : null,
          metadata: entry.metadata ?? undefined,
          ip: entry.ip ?? null,
          userAgent: entry.userAgent ?? null,
          requestId: entry.requestId ?? null,
        },
        tx,
      );
    } catch (err) {
      // Inside a transaction we must propagate so the business change rolls back with it.
      if (tx) throw err;
      logger.error({ err, action: entry.action }, 'failed to write audit log');
    }
  },
  list: (args) => auditModel.list(args),
};
