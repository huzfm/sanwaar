'use client';

import { api } from './api';

/**
 * Direct-to-storage upload: ask the API for a short-lived signed URL, PUT the file there,
 * then ask the API to verify it (magic bytes, size, re-encode images, strip EXIF).
 * Returns { id, url, width, height } once the server has accepted the file.
 * @param {File} file
 * @param {'PRODUCT_IMAGE'|'KYC_DOCUMENT'|'DELIVERY_PROOF'|'QC_PHOTO'|'ARTIST_PORTFOLIO'} purpose
 */
export async function uploadFile(file, purpose) {
  const target = await api('/uploads', {
    method: 'POST',
    body: { purpose, contentType: file.type || 'application/octet-stream', sizeBytes: file.size },
  });
  if (file.size > target.maxBytes) throw new Error('File is too large');
  const put = await fetch(target.url, {
    method: target.method ?? 'PUT',
    headers: target.headers ?? {},
    body: file,
  });
  if (!put.ok) throw new Error('Upload failed. Please try again.');
  return api(`/uploads/${target.uploadId}/complete`, { method: 'POST' });
}
