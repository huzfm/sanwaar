/**
 * fetch with timeout and JSON handling for third-party integrations.
 * @param {string} url
 * @param {RequestInit & { timeoutMs?: number }} [init]
 */
export async function httpJson(url, { timeoutMs = 10_000, ...init } = {}) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} from ${new URL(url).host}`);
    Object.assign(err, { status: res.status, body });
    throw err;
  }
  return body;
}
