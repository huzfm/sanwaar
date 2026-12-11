import { Router } from 'express';
import { issueCsrf } from '#src/middlewares/csrf.js';
import authRoutes from './auth.routes.js';
import staffAuthRoutes from './staffAuth.routes.js';
import publicRoutes from './public.routes.js';
import customerRoutes from './customer.routes.js';
import uploadRoutes from './upload.routes.js';
import vendorRoutes from './vendor.routes.js';
import artistRoutes from './artist.routes.js';
import deliveryRoutes from './delivery.routes.js';
import adminRoutes from './admin.routes.js';

/** Versioned API router, mounted at /api/v1 (after CSRF verification). */
const router = Router();

router.get('/csrf', issueCsrf);
router.use('/auth', authRoutes);
router.use('/staff-auth', staffAuthRoutes);
router.use('/uploads', uploadRoutes);
router.use('/vendor', vendorRoutes);
router.use('/artist', artistRoutes);
router.use('/delivery', deliveryRoutes);
router.use('/admin', adminRoutes);
router.use('/', publicRoutes);
router.use('/', customerRoutes);

export default router;
