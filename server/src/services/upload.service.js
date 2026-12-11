import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { fileTypeFromBuffer } from 'file-type';
import { UPLOAD_LIMITS } from '#src/config/constants.js';
import { uploadModel } from '#src/models/upload.model.js';
import { storage } from '#src/integrations/storage/index.js';
import { ApiError } from '#src/utils/ApiError.js';
import { randomToken } from '#src/utils/crypto.js';
import { logger } from '#src/utils/logger.js';

const MAX_PIXELS = 60_000_000;
const FOLDER = {
  PRODUCT_IMAGE: 'products',
  ARTIST_PORTFOLIO: 'artists',
  KYC_DOCUMENT: 'kyc',
  DELIVERY_PROOF: 'delivery',
  QC_PHOTO: 'qc',
};

/** Which roles may upload for which purpose. */
const PURPOSE_ROLES = {
  PRODUCT_IMAGE: ['VENDOR', 'ADMIN', 'SUPER_ADMIN'],
  KYC_DOCUMENT: ['VENDOR'],
  ARTIST_PORTFOLIO: ['ARTIST', 'ADMIN', 'SUPER_ADMIN'],
  DELIVERY_PROOF: ['DELIVERY_EXECUTIVE', 'MANAGER', 'ADMIN', 'SUPER_ADMIN'],
  QC_PHOTO: ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY_EXECUTIVE'],
};

/**
 * Upload pipeline:
 * 1. Client asks for a presigned PUT URL; the raw file lands in the PRIVATE bucket under incoming/.
 * 2. Client calls complete: the server reads the bytes, checks the type by MAGIC BYTES (not the
 *    extension/header), enforces size, and re-encodes images with sharp (strips EXIF/GPS and any
 *    embedded payload) to WebP under a random name in the target bucket.
 * 3. The raw incoming object is deleted. Public images go to the CDN bucket; KYC, delivery proof
 *    and QC photos stay private and are only served by short-lived signed URLs.
 */
export const uploadService = {
  async createUpload(user, { purpose, contentType, sizeBytes }) {
    const limits = UPLOAD_LIMITS[purpose];
    if (!limits || !PURPOSE_ROLES[purpose].includes(user.role))
      throw ApiError.forbidden('You cannot upload this kind of file');
    if (!limits.mimes.includes(contentType))
      throw ApiError.badRequest('This file type is not allowed');
    if (sizeBytes > limits.maxBytes)
      throw ApiError.badRequest(
        `File is too large (max ${Math.round(limits.maxBytes / 1048576)} MB)`,
      );
    const id = randomUUID();
    const incomingKey = `incoming/${FOLDER[purpose]}/${id}`;
    const upload = await uploadModel.create({
      id,
      ownerId: user.id,
      purpose,
      incomingKey,
      isPublic: limits.public,
      expiresAt: new Date(Date.now() + 60 * 60_000),
    });
    const target = await storage.createUploadUrl(incomingKey, contentType, limits.maxBytes);
    return { uploadId: upload.id, ...target, maxBytes: limits.maxBytes };
  },

  async completeUpload(user, uploadId) {
    const upload = await uploadModel.findForOwner(uploadId, user.id);
    if (!upload) throw ApiError.notFound('Upload not found');
    if (upload.status === 'READY' || upload.status === 'ATTACHED') return upload;
    if (upload.status !== 'PENDING') throw ApiError.badRequest('This upload was rejected');
    const limits = UPLOAD_LIMITS[upload.purpose];

    const raw = await storage.getObject('private', upload.incomingKey);
    if (!raw) throw ApiError.badRequest('File not received yet. Please upload it first.');
    const reject = async (reason) => {
      await uploadModel.update(upload.id, { status: 'REJECTED', rejectReason: reason });
      await storage.deleteObject('private', upload.incomingKey).catch(() => {});
      throw ApiError.badRequest(reason);
    };
    if (raw.length > limits.maxBytes) return reject('File is too large');

    const detected = await fileTypeFromBuffer(raw);
    if (!detected || !limits.mimes.includes(detected.mime))
      return reject('File content does not match an allowed type');

    let body = raw;
    let mimeType = detected.mime;
    let ext = detected.ext;
    let width = null;
    let height = null;
    if (detected.mime.startsWith('image/')) {
      try {
        const out = await sharp(raw, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
          .rotate() // apply EXIF orientation before metadata is dropped
          .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer({ resolveWithObject: true }); // sharp drops all metadata (EXIF/GPS/ICC) by default
        body = out.data;
        width = out.info.width;
        height = out.info.height;
        mimeType = 'image/webp';
        ext = 'webp';
      } catch (err) {
        logger.warn({ err: err.message }, 'image re-encode failed');
        return reject('This image could not be processed');
      }
      if (upload.purpose === 'PRODUCT_IMAGE' && (width < 600 || height < 600))
        return reject('Images must be at least 600 × 600 pixels');
    }

    const finalKey = `${FOLDER[upload.purpose]}/${randomToken(16)}.${ext}`;
    await storage.putObject(upload.isPublic ? 'public' : 'private', finalKey, body, mimeType);
    await storage.deleteObject('private', upload.incomingKey).catch(() => {});
    return uploadModel.update(upload.id, {
      status: 'READY',
      finalKey,
      mimeType,
      sizeBytes: body.length,
      width,
      height,
    });
  },

  /** Resolve READY uploads owned by the user for a purpose (throws if any are missing). */
  async claim(userId, uploadIds, purpose) {
    const rows = await uploadModel.findReadyForOwner(uploadIds, userId, purpose);
    if (rows.length !== new Set(uploadIds).size)
      throw ApiError.badRequest('One or more files are not ready');
    return uploadIds.map((id) => rows.find((r) => r.id === id));
  },

  markAttached: (ids) => uploadModel.markAttached(ids),
  publicUrl: (key) => storage.publicUrl(key),
  signedUrl: (key, ttl = 300) => storage.signedReadUrl(key, ttl),

  /** Cleanup of abandoned uploads (maintenance job). */
  async purgeExpired() {
    const rows = await uploadModel.expired();
    for (const u of rows) {
      await storage.deleteObject('private', u.incomingKey).catch(() => {});
      if (u.finalKey && u.status !== 'ATTACHED')
        await storage.deleteObject(u.isPublic ? 'public' : 'private', u.finalKey).catch(() => {});
      await uploadModel.remove(u.id).catch(() => {});
    }
    return rows.length;
  },
};
