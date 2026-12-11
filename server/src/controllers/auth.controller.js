import { authService } from '#src/services/auth.service.js';
import { accountService } from '#src/services/account.service.js';
import { serializeMe } from '#src/serializers/user.serializer.js';
import { ctx, ok } from './helpers.js';

const fullCtx = (req) => ({ ...ctx(req), userAgent: req.get('user-agent') ?? null });
const authResult = (r) => (r.user ? { status: r.status ?? r.step, user: serializeMe(r.user) } : r);

/** Customer (web) auth + account endpoints. Cookies are set by the service. */
export const authController = {
  requestOtp: async (req, res) =>
    ok(res, await authService.requestOtp({ phone: req.body.phone, ip: req.ip })),
  verifyOtp: async (req, res) =>
    ok(res, authResult(await authService.verifyOtp(req.body, res, fullCtx(req)))),
  signup: async (req, res) =>
    ok(res, authResult(await authService.completeSignup(req.body, res, fullCtx(req))), 201),
  registerEmail: async (req, res) =>
    ok(res, await authService.registerEmail(req.body, fullCtx(req)), 202),
  loginEmail: async (req, res) =>
    ok(res, authResult(await authService.loginEmail(req.body, res, fullCtx(req)))),
  verifyEmail: async (req, res) => ok(res, await authService.verifyEmail(req.body.token)),
  forgot: async (req, res) => ok(res, await authService.forgotPassword(req.body.email), 202),
  reset: async (req, res) =>
    ok(res, await authService.resetPassword(req.body.token, req.body.password, fullCtx(req))),
};

/** Shared account endpoints; `aud` is bound per app in the routers. */
export const accountController = (aud) => ({
  refresh: async (req, res) =>
    ok(res, { user: serializeMe(await accountService.refresh(req, res, aud, fullCtx(req))) }),
  logout: async (req, res) => {
    await accountService.logout(req, res, aud, fullCtx(req));
    ok(res, { loggedOut: true });
  },
  logoutAll: async (req, res) => {
    await accountService.logoutAll(req, res, aud, fullCtx(req));
    ok(res, { loggedOut: true });
  },
  me: async (req, res) => ok(res, serializeMe(await accountService.me(req.user.id))),
  updateMe: async (req, res) =>
    ok(res, serializeMe(await accountService.updateProfile(req.user.id, req.body))),
  changePassword: async (req, res) => {
    await accountService.changePassword(req, res, aud, req.body, fullCtx(req));
    ok(res, { changed: true });
  },
  sessions: async (req, res) => ok(res, await accountService.sessions(req.user.id, req.user.sid)),
  revokeSession: async (req, res) => {
    await accountService.revokeSession(req.user.id, req.valid.params.familyId, fullCtx(req));
    ok(res, { revoked: true });
  },
  consents: async (req, res) => ok(res, await accountService.consents(req.user.id)),
  exportData: async (req, res) => {
    res.setHeader('Content-Disposition', 'attachment; filename="sanwaar-my-data.json"');
    ok(res, await accountService.exportData(req.user.id, fullCtx(req)));
  },
  requestDeletion: async (req, res) =>
    ok(res, await accountService.requestDeletion(req.user.id, req.body.reason, fullCtx(req)), 202),
});
