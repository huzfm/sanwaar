import { Router } from 'express';
import { vendorController as c } from '#src/controllers/vendor.controller.js';
import { authenticate } from '#src/middlewares/auth.js';
import { requirePermission } from '#src/middlewares/rbac.js';
import { validate } from '#src/middlewares/validate.js';
import { limiters } from '#src/middlewares/rateLimit.js';
import { P } from '#src/config/permissions.js';
import { catalogSchemas as s } from '#src/validators/catalog.validator.js';
import { commerceSchemas as cs } from '#src/validators/commerce.validator.js';

/** Vendor area. Pending vendors can complete their profile/KYC; selling needs approval (service-level). */
const router = Router();
router.use(authenticate('ADMIN'), requirePermission(P.PRODUCT_MANAGE_OWN));

router.get('/profile', c.profile);
router.patch('/profile', validate(s.vendorProfile), c.updateProfile);
router.get('/kyc', c.kyc);
router.put('/kyc', limiters.write, validate(s.kyc), c.submitKyc);

router.get('/products', validate(s.vendorList), c.products);
router.post('/products', limiters.write, validate(s.createProduct), c.createProduct);
router.get('/products/:id', validate(cs.idParam), c.product);
router.patch('/products/:id', limiters.write, validate(s.updateProduct), c.updateProduct);
router.post('/products/:id/images', limiters.write, validate(s.productImages), c.addImages);
router.put('/products/:id/images/order', validate(s.reorderImages), c.reorderImages);
router.delete('/products/:id/images/:imageId', validate(s.imageParam), c.removeImage);
router.post('/products/:id/submit', validate(cs.idParam), c.submit);
router.post('/products/:id/archive', validate(cs.idParam), c.archive);
router.post(
  '/products/:id/inventory',
  requirePermission(P.INVENTORY_MANAGE_OWN),
  validate(s.addInventory),
  c.addInventory,
);
router.patch(
  '/products/:id/inventory/:itemId',
  requirePermission(P.INVENTORY_MANAGE_OWN),
  validate(s.updateInventory),
  c.updateInventory,
);
router.post(
  '/products/:id/inventory/:itemId/blocks',
  requirePermission(P.INVENTORY_MANAGE_OWN),
  validate(s.blockDates),
  c.blockDates,
);
router.delete(
  '/products/:id/inventory/:itemId/blocks/:blockId',
  requirePermission(P.INVENTORY_MANAGE_OWN),
  validate(s.unblock),
  c.unblockDates,
);

router.get('/orders', requirePermission(P.VENDOR_ORDER_READ_OWN), validate(cs.page), c.orders);
router.get('/payouts', requirePermission(P.PAYOUT_READ_OWN), validate(cs.page), c.payouts);
router.get('/statement', requirePermission(P.PAYOUT_READ_OWN), c.statement);

export default router;
