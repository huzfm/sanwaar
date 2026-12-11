import { auditCtx } from '#src/middlewares/audit.js';
import { pageMeta, toSkipTake } from '#src/utils/pagination.js';
import { sendSuccess } from '#src/utils/response.js';

/** Thin-controller helpers: request -> service args, and response envelopes. */
export const ctx = auditCtx;
export const q = (req) => req.valid?.query ?? {};
export const p = (req) => req.valid?.params ?? req.params;
export const page = (req) => toSkipTake(q(req));
export const ok = (res, data, status = 200) => sendSuccess(res, data, status);
export const okPage = (res, req, [rows, total], map = (x) => x) =>
  sendSuccess(res, rows.map(map), 200, pageMeta(q(req), total));
export const meta = (req) => ({ ip: req.ip, userAgent: req.get('user-agent') ?? null });
