/**
 * Browser API client for the Sanwaar API.
 *
 * - Auth lives in httpOnly cookies set by the API; JS never sees tokens (credentials: 'include').
 * - State-changing requests carry the double-submit CSRF token from GET /csrf.
 * - On 401 the client tries one silent refresh (rotating refresh token), then retries once.
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const PREFIX = '/api/v1';
const SAFE = new Set(['GET', 'HEAD']);

export class ApiRequestError extends Error {
  /** @param {number} status @param {{ code?: string, message?: string, details?: any }} [error] @param {any} [meta] */
  constructor(status, error, meta) {
    super(
      error?.message ??
        (status === 0 ? 'Network error. Check your connection.' : 'Something went wrong'),
    );
    this.status = status;
    this.code = error?.code;
    this.details = error?.details;
    this.meta = meta;
  }
}

/** @type {Promise<string> | null} */
let csrfPromise = null;
function csrfToken(force = false) {
  if (force || !csrfPromise) {
    csrfPromise = fetch(`${API_URL}${PREFIX}/csrf`, { credentials: 'include' })
      .then((r) => r.json())
      .then((b) => b.data.csrfToken)
      .catch((e) => {
        csrfPromise = null;
        throw e;
      });
  }
  return csrfPromise;
}

/** @type {Promise<boolean> | null} */
let refreshing = null;
function refreshSession(audiencePath) {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await raw('POST', `${audiencePath}/refresh`, undefined, {});
        return res.ok;
      } finally {
        setTimeout(() => (refreshing = null), 0);
      }
    })();
  }
  return refreshing;
}

async function raw(method, path, body, headers) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (!SAFE.has(method)) h['X-CSRF-Token'] = await csrfToken();
  return fetch(`${API_URL}${PREFIX}${path}`, {
    method,
    credentials: 'include',
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/**
 * @param {string} path path under /api/v1, e.g. "/products"
 * @param {{ method?: string, body?: any, headers?: Record<string,string>, auth?: 'web'|'admin', withMeta?: boolean }} [opts]
 */
export async function api(
  path,
  { method = 'GET', body, headers = {}, auth = 'admin', withMeta = false } = {},
) {
  const refreshPath = auth === 'admin' ? '/staff-auth' : '/auth';
  let res;
  try {
    res = await raw(method, path, body, headers);
    let json = await res.json().catch(() => null);
    if (res.status === 403 && json?.error?.code === 'CSRF_FAILED') {
      await csrfToken(true);
      res = await raw(method, path, body, headers);
      json = await res.json().catch(() => null);
    }
    if (res.status === 401 && !path.startsWith(`${refreshPath}/refresh`) && hasSessionHint(auth)) {
      if (await refreshSession(refreshPath)) {
        res = await raw(method, path, body, headers);
        json = await res.json().catch(() => null);
      }
    }
    if (!res.ok || !json?.success) throw new ApiRequestError(res.status, json?.error);
    return withMeta ? { data: json.data, meta: json.meta } : json.data;
  } catch (err) {
    if (err instanceof ApiRequestError) throw err;
    throw new ApiRequestError(0);
  }
}

/** The API sets a non-httpOnly presence cookie alongside the session; it carries no secret. */
export function hasSessionHint(auth = 'admin') {
  if (typeof document === 'undefined') return false;
  const name = auth === 'admin' ? 'swa_session' : 'sw_session';
  return document.cookie.split('; ').some((c) => c.startsWith(`${name}=`));
}

/** Build a query string, skipping empty values. */
export function qs(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

/** Random idempotency key per checkout attempt. */
export const newIdempotencyKey = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
