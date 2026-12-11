const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const inrExact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
});

/** Paise to "₹12,000" (whole rupees) or "₹12,000.50" when exact. */
export const formatPaise = (paise, { exact = false } = {}) =>
  paise == null ? '—' : (exact && paise % 100 ? inrExact : inr).format(paise / 100);

const IST = 'Asia/Kolkata';
export const formatDate = (d, opts = {}) =>
  d
    ? new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: IST,
        ...opts,
      }).format(new Date(d))
    : '—';
export const formatDateTime = (d) =>
  d
    ? new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: IST,
      }).format(new Date(d))
    : '—';
export const formatTime = (d) =>
  new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IST }).format(
    new Date(d),
  );

/** Today in IST as YYYY-MM-DD. */
export const todayYmd = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(new Date());
export const addDaysYmd = (ymd, n) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const MODE_LABEL = { BUY: 'Buy', RENT: 'Rent', BOTH: 'Buy or rent' };
export const CONDITION_LABEL = { NEW: 'New', LIKE_NEW: 'Like new', USED: 'Pre-loved' };
export const ARTIST_TYPE_LABEL = {
  MAKEUP: 'Makeup artist',
  HAIR: 'Hairstylist',
  BOTH: 'Makeup & hair',
};

/** Badge variant per order/item status family. */
export function statusVariant(status) {
  if (/CANCEL|REJECT|FAIL|LOST|DAMAGE|DISPUTE/.test(status)) return 'rejected';
  if (/PENDING|AWAIT|REQUEST|UNPAID|HELD/.test(status)) return 'pending';
  if (/DELIVERED|COMPLETED|RETURNED|REFUNDED|PAID|CONFIRMED|APPROVED/.test(status))
    return 'approved';
  return 'progress';
}

export const humanize = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '');
