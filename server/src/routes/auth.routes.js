import { Router } from 'express';
import { authController, accountController } from '#src/controllers/auth.controller.js';
import { authenticate } from '#src/middlewares/auth.js';
import { validate } from '#src/middlewares/validate.js';
import { limiters } from '#src/middlewares/rateLimit.js';
import { authSchemas as s } from '#src/validators/auth.validator.js';

/** Customer auth (web app, WEB audience cookies). */
const router = Router();
const account = accountController('WEB');
const auth = authenticate('WEB');

router.post('/otp/request', limiters.otp, validate(s.otpRequest), authController.requestOtp);
router.post('/otp/verify', limiters.login, validate(s.otpVerify), authController.verifyOtp);
router.post('/signup', limiters.login, validate(s.signup), authController.signup);
router.post(
  '/email/register',
  limiters.login,
  validate(s.emailRegister),
  authController.registerEmail,
);
router.post('/email/login', limiters.login, validate(s.emailLogin), authController.loginEmail);
router.post('/email/verify', limiters.login, validate(s.verifyEmail), authController.verifyEmail);
router.post('/password/forgot', limiters.passwordReset, validate(s.forgot), authController.forgot);
router.post('/password/reset', limiters.passwordReset, validate(s.reset), authController.reset);
router.post('/refresh', limiters.refresh, account.refresh);
router.post('/logout', authenticate('WEB', { optional: true }), account.logout);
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
router.get('/me/consents', auth, account.consents);
router.get('/me/export', auth, limiters.support, account.exportData);
router.post('/me/delete', auth, validate(s.deleteAccount), account.requestDeletion);

export default router;
