import { staffAuthService } from '#src/services/staffAuth.service.js';
import { serializeMe } from '#src/serializers/user.serializer.js';
import { ctx, ok } from './helpers.js';

const fullCtx = (req) => ({ ...ctx(req), userAgent: req.get('user-agent') ?? null });
const step = (r) => (r.user ? { step: r.step, user: serializeMe(r.user) } : r);

/** Admin-app sign-in (staff, vendors, artists, delivery executives). */
export const staffAuthController = {
  login: async (req, res) =>
    ok(res, step(await staffAuthService.login(req.body, res, fullCtx(req)))),
  initialPassword: async (req, res) =>
    ok(res, step(await staffAuthService.changeInitialPassword(req.body, res, fullCtx(req)))),
  totpSetup: async (req, res) => ok(res, await staffAuthService.setupTotp(req.body)),
  totpEnable: async (req, res) =>
    ok(res, step(await staffAuthService.enableTotp(req.body, res, fullCtx(req)))),
  totpVerify: async (req, res) =>
    ok(res, step(await staffAuthService.verifyTotp(req.body, res, fullCtx(req)))),
  otpRequest: async (req, res) =>
    ok(res, await staffAuthService.requestOtp({ phone: req.body.phone, ip: req.ip })),
  otpVerify: async (req, res) =>
    ok(res, step(await staffAuthService.verifyOtp(req.body, res, fullCtx(req)))),
  vendorSignup: async (req, res) =>
    ok(res, await staffAuthService.vendorSignup(req.body, fullCtx(req)), 202),
  verifyEmail: async (req, res) => ok(res, await staffAuthService.verifyEmail(req.body.token)),
  forgot: async (req, res) => ok(res, await staffAuthService.forgotPassword(req.body.email), 202),
  reset: async (req, res) =>
    ok(res, await staffAuthService.resetPassword(req.body.token, req.body.password, fullCtx(req))),
};
