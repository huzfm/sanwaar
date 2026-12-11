import { Router } from 'express';
import { artistSelfController as c } from '#src/controllers/artistSelf.controller.js';
import { authenticate } from '#src/middlewares/auth.js';
import { requirePermission } from '#src/middlewares/rbac.js';
import { validate } from '#src/middlewares/validate.js';
import { P } from '#src/config/permissions.js';
import { adminSchemas as s } from '#src/validators/admin.validator.js';
import { idParam } from '#src/validators/common.js';
import { commerceSchemas as cs } from '#src/validators/commerce.validator.js';

/** Artist self-service area (profile, availability, own bookings). */
const router = Router();
router.use(authenticate('ADMIN'), requirePermission(P.ARTIST_PROFILE_MANAGE_OWN));

router.get('/profile', c.profile);
router.patch('/profile', validate(s.artistProfile), c.updateProfile);
router.put('/availability', validate(s.availability), c.setAvailability);
router.get('/time-off', c.timeOff);
router.post('/time-off', validate(s.timeOff), c.addTimeOff);
router.delete('/time-off/:id', validate({ params: idParam }), c.removeTimeOff);
router.get(
  '/bookings',
  requirePermission(P.ARTIST_BOOKING_READ_OWN),
  validate(s.artistBookings),
  c.bookings,
);
router.get(
  '/bookings/:id',
  requirePermission(P.ARTIST_BOOKING_READ_OWN),
  validate({ params: idParam }),
  c.booking,
);
router.post(
  '/bookings/:id/finish',
  requirePermission(P.ARTIST_BOOKING_READ_OWN),
  validate(s.bookingFinish),
  c.finish,
);
router.get('/payouts', validate(cs.page), c.payouts);

export default router;
