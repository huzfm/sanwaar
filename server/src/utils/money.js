/**
 * Money is always integer paise. Never use floats for amounts.
 * Rates are basis points (1% = 100 bps) so they stay integers too.
 */

/** @param {unknown} v */
export function assertPaise(v) {
  if (!Number.isSafeInteger(v)) throw new TypeError(`Expected integer paise, got ${String(v)}`);
  return /** @type {number} */ (v);
}

/** Parse a rupee string like "1499.50" into paise without float math. */
export function rupeesToPaise(/** @type {string} */ rupees) {
  const m = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(String(rupees).trim());
  if (!m) throw new TypeError(`Invalid rupee amount: ${rupees}`);
  const paise = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'));
  return assertPaise(m[1] ? -paise : paise);
}

/** Format paise as a rupee display string, e.g. 149950 -> "₹1,499.50". */
export function formatPaise(/** @type {number} */ paise) {
  assertPaise(paise);
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
}

/**
 * Apply a basis-point rate with round-half-up, entirely in integers.
 * @param {number} paise
 * @param {number} bps
 */
export function applyBps(paise, bps) {
  assertPaise(paise);
  assertPaise(bps);
  const product = BigInt(paise) * BigInt(bps);
  const rounded = (product * 2n + 10000n) / 20000n; // round half up for non-negative values
  return Number(rounded);
}

/**
 * Split an amount into integer parts proportional to weights; remainders go to the first parts,
 * so the parts always sum exactly to the total.
 * @param {number} paise
 * @param {number[]} weights
 */
export function allocate(paise, weights) {
  assertPaise(paise);
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) throw new RangeError('weights must sum to a positive number');
  const parts = weights.map((w) => Math.floor((paise * w) / total));
  let remainder = paise - parts.reduce((a, b) => a + b, 0);
  for (let i = 0; remainder > 0; i = (i + 1) % parts.length, remainder--) parts[i] += 1;
  return parts;
}
