import { hash, verify } from '@node-rs/argon2';

/** argon2id with OWASP-recommended parameters (19 MiB, t=2, p=1). */
const OPTIONS = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (/** @type {string} */ plain) => hash(plain, OPTIONS);

/** Constant-ish time even when the user does not exist (pass a dummy hash). */
export async function verifyPassword(
  /** @type {string|null|undefined} */ stored,
  /** @type {string} */ plain,
) {
  try {
    return await verify(stored ?? DUMMY_HASH, plain);
  } catch {
    return false;
  }
}

const DUMMY_HASH = await hash('dummy-password-for-timing', OPTIONS);
