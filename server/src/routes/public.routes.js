import { Router } from 'express';
import { publicController as c } from '#src/controllers/public.controller.js';
import { customerController } from '#src/controllers/customer.controller.js';
import { authenticate } from '#src/middlewares/auth.js';
import { validate } from '#src/middlewares/validate.js';
import { limiters } from '#src/middlewares/rateLimit.js';
import { catalogSchemas as s } from '#src/validators/catalog.validator.js';
import { commerceSchemas as cs } from '#src/validators/commerce.validator.js';

/** Unauthenticated catalogue: only APPROVED data, serialized through public DTOs. */
const router = Router();

router.get('/cities', c.cities);
router.get('/serviceability/:pincode', limiters.search, validate(s.pincode), c.pincode);
router.get('/categories', c.categories);
router.get('/policies', c.policies);
router.get('/products', limiters.search, validate(s.search), c.search);
router.get('/products/:slug', validate(s.slug), c.product);
router.get(
  '/products/:slug/availability',
  limiters.search,
  validate(s.availability),
  c.availability,
);
router.get('/products/:slug/reviews', validate(s.reviewsPage), c.productReviews);
router.get('/artists', limiters.search, validate(cs.artistList), c.artists);
router.get('/artists/:slug', validate(s.slug), c.artist);
router.get('/artists/:slug/slots', limiters.search, validate(cs.slots), c.artistSlots);
router.get('/artists/:slug/reviews', validate(s.reviewsPage), c.artistReviews);
router.post(
  '/support',
  authenticate('WEB', { optional: true }),
  limiters.support,
  validate(cs.support),
  customerController.createTicket,
);

export default router;
