import { vendorModel, vendorKycModel } from '#src/models/vendor.model.js';
import { userModel } from '#src/models/user.model.js';
import { uploadModel } from '#src/models/upload.model.js';
import { transaction } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { decryptField, encryptField } from '#src/utils/crypto.js';
import { storage } from '#src/integrations/storage/index.js';
import { tokenService } from './token.service.js';
import { notificationService } from './notification.service.js';
import { auditService, AUDIT } from './audit.service.js';

const KYC_FIELDS = {
  pan: 'panEnc',
  gstin: 'gstinEnc',
  bankAccountName: 'bankAccountNameEnc',
  bankAccountNumber: 'bankAccountNumberEnc',
  bankIfsc: 'bankIfscEnc',
  upiId: 'upiIdEnc',
};
const aad = (vendorId, field) => `vendor_kyc:${vendorId}:${field}`;
const mask = (v) => (v ? `${'•'.repeat(Math.max(0, v.length - 4))}${v.slice(-4)}` : null);

export const vendorService = {
  /** Resolve the vendor record for a VENDOR user (ownership root for all vendor routes). */
  async forUser(userId) {
    const v = await vendorModel.findByUserId(userId);
    if (!v) throw ApiError.forbidden('No seller profile found for this account');
    return v;
  },

  /** Throws unless the vendor is approved (required to list products and receive orders). */
  async requireApproved(userId) {
    const v = await this.forUser(userId);
    if (v.status !== 'APPROVED')
      throw ApiError.forbidden('Your seller account is not approved yet');
    return v;
  },

  async updateProfile(userId, patch) {
    const v = await this.forUser(userId);
    return vendorModel.update(v.id, patch);
  },

  /** Vendor submits KYC: fields are encrypted individually (AES-256-GCM, AAD bound to vendor + field). */
  async submitKyc(userId, input) {
    const v = await this.forUser(userId);
    if (v.kyc?.status === 'VERIFIED')
      throw ApiError.conflict('KYC is already verified. Contact support to change it.');
    const data = { status: 'SUBMITTED', submittedAt: new Date(), reviewNotes: null };
    for (const [field, col] of Object.entries(KYC_FIELDS)) {
      if (input[field]) data[col] = encryptField(String(input[field]).trim(), aad(v.id, field));
    }
    if (input.documentUploadIds?.length) {
      const uploads = await uploadModel.findReadyForOwner(
        input.documentUploadIds,
        userId,
        'KYC_DOCUMENT',
      );
      if (uploads.length !== input.documentUploadIds.length)
        throw ApiError.badRequest('One or more documents are not ready');
      data.documentKeys = uploads.map((u) => ({
        uploadId: u.id,
        key: u.finalKey,
        mimeType: u.mimeType,
      }));
      await uploadModel.markAttached(uploads.map((u) => u.id));
    }
    await vendorKycModel.upsert(v.id, data);
    return this.kycSummary(v.id);
  },

  /** Masked summary safe for the vendor themselves and for list views. */
  async kycSummary(vendorId) {
    const k = await vendorKycModel.findByVendor(vendorId);
    if (!k) return { status: 'NOT_SUBMITTED' };
    const out = {
      status: k.status,
      submittedAt: k.submittedAt,
      reviewedAt: k.reviewedAt,
      reviewNotes: k.reviewNotes,
      documents: (k.documentKeys ?? []).length,
    };
    for (const [field, col] of Object.entries(KYC_FIELDS))
      out[field] = k[col] ? mask(decryptField(k[col], aad(vendorId, field))) : null;
    return out;
  },

  /** Full decrypted KYC for authorised reviewers. Every reveal is audited. */
  async revealKyc(vendorId, ctx) {
    const k = await vendorKycModel.findByVendor(vendorId);
    if (!k) throw ApiError.notFound('No KYC submitted');
    const out = { status: k.status, submittedAt: k.submittedAt, reviewNotes: k.reviewNotes };
    for (const [field, col] of Object.entries(KYC_FIELDS))
      out[field] = k[col] ? decryptField(k[col], aad(vendorId, field)) : null;
    out.documents = await Promise.all(
      (k.documentKeys ?? []).map(async (d) => ({
        mimeType: d.mimeType,
        url: await storage.signedReadUrl(d.key, 300),
      })),
    );
    await auditService.record({
      ...ctx,
      action: AUDIT.KYC_VIEWED,
      entityType: 'vendor',
      entityId: vendorId,
    });
    return out;
  },

  async reviewKyc(vendorId, { decision, notes }, ctx) {
    const k = await vendorKycModel.findByVendor(vendorId);
    if (!k || k.status === 'NOT_SUBMITTED') throw ApiError.badRequest('KYC has not been submitted');
    const status = decision === 'VERIFY' ? 'VERIFIED' : 'REJECTED';
    if (status === 'REJECTED' && !notes)
      throw ApiError.validation([{ path: 'notes', message: 'A reason is required' }]);
    await vendorKycModel.upsert(vendorId, {
      status,
      reviewNotes: notes ?? null,
      reviewedAt: new Date(),
      reviewedById: ctx.actorId,
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.KYC_REVIEWED,
      entityType: 'vendor',
      entityId: vendorId,
      metadata: { status },
    });
    return this.kycSummary(vendorId);
  },

  list: (args) => vendorModel.list(args),

  async getAdmin(vendorId) {
    const v = await vendorModel.findById(vendorId);
    if (!v) throw ApiError.notFound('Vendor not found');
    return v;
  },

  /** Approve / reject / suspend / reinstate a vendor. Suspension signs the vendor out everywhere. */
  async setStatus(vendorId, { status, reason }, ctx) {
    const v = await this.getAdmin(vendorId);
    if (['REJECTED', 'SUSPENDED'].includes(status) && !reason)
      throw ApiError.validation([{ path: 'reason', message: 'A reason is required' }]);
    const userStatus =
      status === 'APPROVED'
        ? 'ACTIVE'
        : status === 'SUSPENDED'
          ? 'SUSPENDED'
          : status === 'REJECTED'
            ? 'DEACTIVATED'
            : 'PENDING_APPROVAL';
    await transaction(async (tx) => {
      await vendorModel.update(
        vendorId,
        {
          status,
          statusReason: reason ?? null,
          ...(status === 'APPROVED' ? { approvedAt: new Date(), approvedById: ctx.actorId } : {}),
        },
        tx,
      );
      await userModel.update(
        v.userId,
        {
          status: userStatus,
          ...(userStatus !== 'ACTIVE' ? { tokenVersion: { increment: 1 } } : {}),
        },
        tx,
      );
      if (status === 'SUSPENDED') {
        await tx.product.updateMany({
          where: { vendorId, status: 'APPROVED' },
          data: { status: 'SUSPENDED' },
        });
      }
      await auditService.record(
        {
          ...ctx,
          action: AUDIT.VENDOR_STATUS,
          entityType: 'vendor',
          entityId: vendorId,
          metadata: { from: v.status, to: status, reason },
        },
        tx,
      );
    });
    if (userStatus !== 'ACTIVE') await tokenService.revokeAllForUser(v.userId, 'vendor_status');
    await notificationService.notify({
      userId: v.userId,
      template: 'VENDOR_STATUS',
      data: { status, reason },
      channels: ['EMAIL', 'IN_APP'],
    });
    return this.getAdmin(vendorId);
  },

  async updateAdmin(vendorId, patch, ctx) {
    await this.getAdmin(vendorId);
    const v = await vendorModel.update(vendorId, patch);
    await auditService.record({
      ...ctx,
      action: AUDIT.VENDOR_STATUS,
      entityType: 'vendor',
      entityId: vendorId,
      metadata: { patch },
    });
    return v;
  },
};
