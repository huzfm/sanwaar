/**
 * Indian mobile numbers normalised to E.164 (+91XXXXXXXXXX).
 * Accepts "98xxxxxxxx", "+91 98xxx xxxxx", "091-98xxxxxxxx".
 * @param {string} input
 * @returns {string | null}
 */
export function normalizeIndianPhone(input) {
  const digits = String(input ?? '').replace(/[^\d]/g, '');
  const local =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits.length === 13 && digits.startsWith('091')
          ? digits.slice(3)
          : digits;
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

/** "+919812345678" -> "+91 ••••• •5678" for display in logs/UI. */
export const maskPhone = (/** @type {string|null|undefined} */ phone) =>
  phone ? `${phone.slice(0, 3)} ••••• •${phone.slice(-4)}` : null;
