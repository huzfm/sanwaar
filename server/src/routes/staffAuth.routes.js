import { Router } from 'express';
import { staffAuthController as c } from '#src/controllers/staffAuth.controller.js';
import { accountController } from '#src/controllers/auth.controller.js';
import { authenticate } from '#src/middlewares/auth.js';
import { validate } from '#src/middlewares/validate.js';
import { limiters } from '#src/middlewares/rateLimit.js';
import { authSchemas as s } from '#src/validators/auth.validator.js';

/** Admin-app auth (ADMIN audience cookies): staff, vendors, artists, delivery executives. */
const router = Router();
const account = accountController('ADMIN');
const auth = authenticate('ADMIN', { allowPasswordChangePending: true });

router.post('/login', limiters.login, validate(s.staffLogin), c.login);
router.post('/password/initial', limiters.login, validate(s.initialPassword), c.initialPassword);
router.post('/totp/setup', limiters.login, validate(s.totpSetup), c.totpSetup);
router.post('/totp/enable', limiters.login, validate(s.totpCode), c.totpEnable);
router.post('/totp/verify', limiters.login, validate(s.totpCode), c.totpVerify);
router.post('/otp/request', limiters.otp, validate(s.otpRequest), c.otpRequest);
router.post('/otp/verify', limiters.login, validate(s.otpVerify), c.otpVerify);
router.post('/vendor/signup', limiters.login, validate(s.vendorSignup), c.vendorSignup);
router.post('/email/verify', limiters.login, validate(s.verifyEmail), c.verifyEmail);
router.post('/password/forgot', limiters.passwordReset, validate(s.forgot), c.forgot);
router.post('/password/reset', limiters.passwordReset, validate(s.reset), c.reset);
router.post('/refresh', limiters.refresh, account.refresh);
router.post(
  '/logout',
  authenticate('ADMIN', { optional: true, allowPasswordChangePending: true }),
  account.logout,
);
router.post('/logout-all', auth, account.logoutAll);

router.get('/me', auth, account.me);
router.patch('/me', auth, validate(s.updateMe), account.updateMe);
router.post(
  '/me/password',
  auth,
  limiters.passwordReset,
  validate(s.changePassword),
  account.changePassword,
);
router.get('/me/sessions', auth, account.sessions);
router.delete('/me/sessions/:familyId', auth, validate(s.sessionParam), account.revokeSession);

export default router;
