/**
 * Extract request metadata for audit log entries. Services call
 * `auditService.record({ ...auditCtx(req), action, entityType, entityId, metadata })`.
 * @param {import('express').Request} req
 */
export const auditCtx = (req) => ({
  actorId: req.user?.id ?? null,
  actorRole: req.user?.role ?? null,
  ip: req.ip,
  userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
  requestId: req.id,
});
