/** Minimal RFC 4180 CSV writer with formula-injection protection for spreadsheet users. */
const cell = (v) => {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * @param {string[]} headers
 * @param {Array<Record<string, unknown>>} rows
 */
export const toCsv = (headers, rows) =>
  [headers.join(','), ...rows.map((r) => headers.map((h) => cell(r[h])).join(','))].join('\r\n');
