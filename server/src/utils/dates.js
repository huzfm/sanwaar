/** All timestamps are stored in UTC; business days are interpreted in IST. */
export const BUSINESS_TZ = 'Asia/Kolkata';

const DAY_MS = 24 * 60 * 60 * 1000;

export const addDays = (/** @type {Date} */ d, /** @type {number} */ n) =>
  new Date(d.getTime() + n * DAY_MS);

/** Whole days between two dates, rounding partial days up (useful for late fees). */
export const daysBetweenCeil = (/** @type {Date} */ from, /** @type {Date} */ to) =>
  Math.max(0, Math.ceil((to.getTime() - from.getTime()) / DAY_MS));

/** Half-open interval overlap check [aStart, aEnd) vs [bStart, bEnd). */
export const rangesOverlap = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

const IST_OFFSET_MIN = 330;

/** Parse "YYYY-MM-DD" as the start of that day in IST, returned as a UTC Date. */
export function istDayStart(/** @type {string} */ ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - IST_OFFSET_MIN * 60_000);
}

/** Format a Date as the IST calendar day "YYYY-MM-DD". */
export function toIstYmd(/** @type {Date} */ date) {
  return new Date(date.getTime() + IST_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}

/** IST weekday (0 = Sunday) of a UTC instant. */
export const istWeekday = (/** @type {Date} */ date) =>
  new Date(date.getTime() + IST_OFFSET_MIN * 60_000).getUTCDay();

/** Instant at IST midnight of `ymd` plus `minutes`. */
export const istMinuteOfDay = (/** @type {string} */ ymd, /** @type {number} */ minutes) =>
  new Date(istDayStart(ymd).getTime() + minutes * 60_000);

export const DAY = DAY_MS;
