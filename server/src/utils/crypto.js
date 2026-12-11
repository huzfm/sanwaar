import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import { env } from '#src/config/env.js';

/** URL-safe random token (for refresh tokens, reset links, idempotency, file names). */
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');

/** Cryptographically random numeric code, e.g. a 6-digit OTP. */
export const randomDigits = (length = 6) => Array.from({ length }, () => randomInt(0, 10)).join('');

/** SHA-256 hex; used to store tokens hashed. Use argon2id (not this) for passwords. */
export const sha256 = (/** @type {string} */ value) =>
  createHash('sha256').update(value).digest('hex');

/** Constant-time string comparison. */
export function safeEqual(/** @type {string} */ a, /** @type {string} */ b) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

const keyring = new Map(env.ENCRYPTION_KEYS.map((k) => [k.version, k.key]));
const current = env.ENCRYPTION_KEYS.at(-1);

/**
 * AES-256-GCM field encryption with key versioning.
 * Output: "<version>.<iv>.<tag>.<ciphertext>" (base64url parts).
 * @param {string} plaintext
 * @param {string} [aad] bind ciphertext to context, e.g. `vendor_kyc:${vendorId}:pan`
 */
export function encryptField(plaintext, aad) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', current.key, iv);
  if (aad) cipher.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [current.version, iv, tag, ct]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

/**
 * @param {string} payload
 * @param {string} [aad]
 */
export function decryptField(payload, aad) {
  const [version, iv, tag, ct] = payload.split('.');
  const key = keyring.get(version);
  if (!key) throw new Error('Unknown encryption key version');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  if (aad) decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ct, 'base64url')), decipher.final()]).toString(
    'utf8',
  );
}

/** True when a value was encrypted with an older key and should be re-encrypted. */
export const needsReencryption = (/** @type {string} */ payload) =>
  payload.split('.')[0] !== current.version;

/** Keyed hash (HMAC-SHA256 with the server pepper) for OTP codes and lookup hashes. */
export const hmac = (/** @type {string} */ value) =>
  createHmac('sha256', env.HASH_PEPPER).update(value).digest('hex');
