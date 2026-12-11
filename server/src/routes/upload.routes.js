import { Router } from 'express';
import { uploadController as c } from '#src/controllers/upload.controller.js';
import { authenticate } from '#src/middlewares/auth.js';
import { validate } from '#src/middlewares/validate.js';
import { limiters } from '#src/middlewares/rateLimit.js';
import { catalogSchemas as s } from '#src/validators/catalog.validator.js';
import { idParam } from '#src/validators/common.js';

/** Upload intents for admin-app users (vendors, artists, executives, staff). */
const router = Router();
router.use(authenticate('ADMIN'));
router.post('/', limiters.upload, validate(s.upload), c.create);
router.post('/:id/complete', limiters.upload, validate({ params: idParam }), c.complete);
export default router;
