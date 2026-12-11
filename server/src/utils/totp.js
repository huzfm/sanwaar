import { createHmac, randomBytes } from 'node:crypto';
import { safeEqual } from './crypto.js';

/** RFC 6238 TOTP (SHA-1, 6 digits, 30s) compatible with Google Authenticator, Authy, 1Password. */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP = 30;

export function base32Encode(/** @type {Buffer} */ buf) {
  let bits = 0,
    value = 0,
    out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(/** @type {string} */ s) {
  let bits = 0,
    value = 0;
  const out = [];
  for (const ch of s.replace(/=+$/, '').toUpperCase()) {
    const idx = ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('invalid base32');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const generateTotpSecret = () => base32Encode(randomBytes(20));

function hotp(/** @type {Buffer} */ key, /** @type {number} */ counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', key).update(buf).digest();
  const off = h[h.length - 1] & 0xf;
  const code = ((h.readUInt32BE(off) & 0x7fffffff) % 1_000_000).toString();
  return code.padStart(6, '0');
}

/**
 * Verify a code within ±1 step. Returns the matched time-step (use it to block replay) or null.
 * @param {string} secret base32
 * @param {string} code
 */
export function verifyTotp(secret, code, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const key = base32Decode(secret);
  const step = Math.floor(now / 1000 / STEP);
  for (const s of [step, step - 1, step + 1]) if (safeEqual(hotp(key, s), code)) return s;
  return null;
}

export const totpUri = (/** @type {string} */ secret, /** @type {string} */ account) =>
  `otpauth://totp/${encodeURIComponent(`Sanwaar:${account}`)}?secret=${secret}&issuer=Sanwaar&algorithm=SHA1&digits=6&period=${STEP}`;

/** Current code for a secret (used by dev tooling and scripts; the server only verifies). */
export const totpAt = (/** @type {string} */ secret, now = Date.now()) =>
  hotp(base32Decode(secret), Math.floor(now / 1000 / STEP));
