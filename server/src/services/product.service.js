import { productModel, productImageModel } from '#src/models/product.model.js';
import { inventoryModel, rentalBlockModel } from '#src/models/inventory.model.js';
import { categoryModel } from '#src/models/category.model.js';
import { transaction } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { uniqueSlug } from '#src/utils/slug.js';
import { istDayStart, addDays } from '#src/utils/dates.js';
import { vendorService } from './vendor.service.js';
import { uploadService } from './upload.service.js';
import { auditService, AUDIT } from './audit.service.js';

const MIN_IMAGES = 4;
const MAX_IMAGES = 10;
/** Edits to these fields on an APPROVED product send it back to review (hidden until approved). */
const REVIEW_FIELDS = [
  'title',
  'description',
  'categoryId',
  'condition',
  'mode',
  'salePricePaise',
  'rentPricePaise',
  'rentPeriodDays',
  'securityDepositPaise',
];
const PRICE_FIELDS = ['salePricePaise', 'rentPricePaise', 'securityDepositPaise', 'rentPeriodDays'];
const EDITABLE = [
  ...REVIEW_FIELDS,
  'occasions',
  'color',
  'fabric',
  'work',
  'gender',
  'sizeChart',
  'measurements',
  'rentalDurations',
  'cleaningBufferDays',
  'alterationRules',
];

function assertModeFields(p) {
  const issues = [];
  if (p.mode !== 'RENT' && !p.salePricePaise)
    issues.push({ path: 'salePricePaise', message: 'Sale price is required to sell' });
  if (p.mode !== 'BUY') {
    if (!p.rentPricePaise)
      issues.push({ path: 'rentPricePaise', message: 'Rent price is required to rent' });
    if (!p.rentPeriodDays)
      issues.push({ path: 'rentPeriodDays', message: 'Rent period is required' });
    if (p.securityDepositPaise === null || p.securityDepositPaise === undefined)
      issues.push({ path: 'securityDepositPaise', message: 'Security deposit is required' });
  }
  if (issues.length) throw ApiError.validation(issues);
}

const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

export const productService = {
  // ─────────────── vendor ───────────────

  async listOwn(userId, { status, skip, take }) {
    const v = await vendorService.forUser(userId);
    return productModel.listForVendor({
      vendorId: v.id,
      where: status ? { status } : {},
      skip,
      take,
    });
  },

  async getOwn(userId, id) {
    const v = await vendorService.forUser(userId);
    const p = await productModel.findForVendor(id, v.id);
    if (!p) throw ApiError.notFound('Product not found');
    return { product: p, vendor: v };
  },

  async create(userId, input, ctx) {
    const v = await vendorService.requireApproved(userId);
    const category = await categoryModel.findById(input.categoryId);
    if (!category?.active)
      throw ApiError.validation([{ path: 'categoryId', message: 'Unknown category' }]);
    const data = pick(input, EDITABLE);
    const product = await productModel.create({
      ...data,
      vendorId: v.id,
      cityId: v.cityId,
      slug: uniqueSlug(input.title),
      hsnCode: category.hsnCode ?? null,
      status: 'DRAFT',
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.PRODUCT_STATUS,
      entityType: 'product',
      entityId: product.id,
      metadata: { created: true },
    });
    return this.getOwn(userId, product.id).then((r) => r.product);
  },

  /**
   * Chosen rule (safe + simple): if a vendor edits price/description/title/category/mode/condition
   * (or images) of an APPROVED product, it returns to PENDING_REVIEW and is hidden from customers
   * until re-approved. Existing orders and rental blocks are unaffected (they hold snapshots).
   */
  async update(userId, id, patch, ctx) {
    const { product } = await this.getOwn(userId, id);
    if (['ARCHIVED', 'SUSPENDED'].includes(product.status))
      throw ApiError.conflict(`Cannot edit a ${product.status.toLowerCase()} product`);
    if (patch.categoryId) {
      const category = await categoryModel.findById(patch.categoryId);
      if (!category?.active)
        throw ApiError.validation([{ path: 'categoryId', message: 'Unknown category' }]);
    }
    const data = pick(patch, EDITABLE);
    const merged = { ...product, ...data };
    if (product.status !== 'DRAFT') assertModeFields(merged);
    const changed = Object.keys(data).filter(
      (k) => JSON.stringify(product[k]) !== JSON.stringify(data[k]),
    );
    const needsReview =
      product.status === 'APPROVED' && changed.some((k) => REVIEW_FIELDS.includes(k));
    if (needsReview) Object.assign(data, { status: 'PENDING_REVIEW', submittedAt: new Date() });

    await productModel.update(id, data);
    const priceChanges = changed.filter((k) => PRICE_FIELDS.includes(k));
    if (priceChanges.length) {
      await auditService.record({
        ...ctx,
        action: AUDIT.PRODUCT_PRICE_CHANGED,
        entityType: 'product',
        entityId: id,
        metadata: Object.fromEntries(
          priceChanges.map((k) => [k, { from: product[k], to: data[k] }]),
        ),
      });
    }
    if (needsReview)
      await auditService.record({
        ...ctx,
        action: AUDIT.PRODUCT_SUBMITTED,
        entityType: 'product',
        entityId: id,
        metadata: { reason: 'edited', fields: changed },
      });
    return (await this.getOwn(userId, id)).product;
  },

  async addImages(userId, id, uploadIds, ctx) {
    const { product } = await this.getOwn(userId, id);
    if (['ARCHIVED', 'SUSPENDED'].includes(product.status))
      throw ApiError.conflict('Cannot edit this product');
    if (product.images.length + uploadIds.length > MAX_IMAGES)
      throw ApiError.badRequest(`A product can have at most ${MAX_IMAGES} images`);
    const uploads = await uploadService.claim(userId, uploadIds, 'PRODUCT_IMAGE');
    await transaction(async (tx) => {
      let order = product.images.length;
      for (const u of uploads) {
        await productImageModel.create(
          {
            productId: id,
            key: u.finalKey,
            url: uploadService.publicUrl(u.finalKey),
            width: u.width,
            height: u.height,
            sortOrder: order++,
          },
          tx,
        );
      }
      await tx.upload.updateMany({
        where: { id: { in: uploads.map((u) => u.id) } },
        data: { status: 'ATTACHED' },
      });
      if (product.status === 'APPROVED')
        await productModel.update(id, { status: 'PENDING_REVIEW', submittedAt: new Date() }, tx);
    });
    if (product.status === 'APPROVED')
      await auditService.record({
        ...ctx,
        action: AUDIT.PRODUCT_SUBMITTED,
        entityType: 'product',
        entityId: id,
        metadata: { reason: 'images_added' },
      });
    return (await this.getOwn(userId, id)).product;
  },

  async removeImage(userId, id, imageId, ctx) {
    const { product } = await this.getOwn(userId, id);
    const res = await productImageModel.deleteForProduct(imageId, id);
    if (res.count === 0) throw ApiError.notFound('Image not found');
    if (product.status === 'APPROVED') {
      await productModel.update(id, { status: 'PENDING_REVIEW', submittedAt: new Date() });
      await auditService.record({
        ...ctx,
        action: AUDIT.PRODUCT_SUBMITTED,
        entityType: 'product',
        entityId: id,
        metadata: { reason: 'image_removed' },
      });
    }
    return (await this.getOwn(userId, id)).product;
  },

  async reorderImages(userId, id, imageIds) {
    const { product } = await this.getOwn(userId, id);
    const own = new Set(product.images.map((i) => i.id));
    if (imageIds.length !== own.size || !imageIds.every((i) => own.has(i)))
      throw ApiError.badRequest('Provide every image id exactly once');
    await productImageModel.reorder(id, imageIds);
    return (await this.getOwn(userId, id)).product;
  },

  async submit(userId, id, ctx) {
    const { product } = await this.getOwn(userId, id);
    if (!['DRAFT', 'REJECTED'].includes(product.status))
      throw ApiError.conflict('Only drafts or rejected products can be submitted');
    assertModeFields(product);
    if (product.images.length < MIN_IMAGES)
      throw ApiError.badRequest(`Add at least ${MIN_IMAGES} images before submitting`);
    if (!product.inventory.some((i) => i.status !== 'RETIRED'))
      throw ApiError.badRequest('Add at least one size to your inventory');
    await productModel.update(id, {
      status: 'PENDING_REVIEW',
      submittedAt: new Date(),
      rejectionReason: null,
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.PRODUCT_SUBMITTED,
      entityType: 'product',
      entityId: id,
    });
    return (await this.getOwn(userId, id)).product;
  },

  async archive(userId, id, ctx) {
    const { product } = await this.getOwn(userId, id);
    if (product.status === 'SUSPENDED')
      throw ApiError.conflict('Suspended products cannot be archived');
    await productModel.update(id, { status: 'ARCHIVED' });
    await auditService.record({
      ...ctx,
      action: AUDIT.PRODUCT_STATUS,
      entityType: 'product',
      entityId: id,
      metadata: { to: 'ARCHIVED', from: product.status },
    });
    return (await this.getOwn(userId, id)).product;
  },

  // ─────────────── inventory (vendor-owned) ───────────────

  async addInventory(userId, id, { size, label, quantity = 1 }) {
    const { product, vendor } = await this.getOwn(userId, id);
    if (quantity < 1 || quantity > 20)
      throw ApiError.badRequest('Quantity must be between 1 and 20');
    const existing = product.inventory.length;
    for (let i = 0; i < quantity; i++) {
      await inventoryModel.create({
        productId: id,
        size,
        label: label ?? null,
        sku: `${vendor.vendorCode}-${product.id.slice(0, 6).toUpperCase()}-${String(existing + i + 1).padStart(3, '0')}`,
      });
    }
    return (await this.getOwn(userId, id)).product;
  },

  async updateInventory(userId, id, itemId, { label, status }) {
    await this.getOwn(userId, id);
    const item = await inventoryModel.findForProduct(itemId, id);
    if (!item) throw ApiError.notFound('Inventory item not found');
    if (status === 'RETIRED') {
      if (item.status === 'RESERVED')
        throw ApiError.conflict('This unit is reserved by a customer right now');
      if (await rentalBlockModel.hasFutureActive(itemId))
        throw ApiError.conflict('This unit has upcoming rentals and cannot be retired');
    }
    if (status && !['AVAILABLE', 'RETIRED'].includes(status))
      throw ApiError.badRequest('Invalid status');
    if (status === 'AVAILABLE' && item.status === 'SOLD')
      throw ApiError.conflict('Sold units cannot be relisted');
    await inventoryModel.update(itemId, {
      ...(label !== undefined ? { label } : {}),
      ...(status ? { status } : {}),
    });
    return (await this.getOwn(userId, id)).product;
  },

  /** Vendor marks a unit unavailable for a date range (repairs, personal use). */
  async blockDates(userId, id, itemId, { from, to, note }) {
    await this.getOwn(userId, id);
    const item = await inventoryModel.findForProduct(itemId, id);
    if (!item) throw ApiError.notFound('Inventory item not found');
    const start = istDayStart(from);
    const end = addDays(istDayStart(to), 1);
    if (end <= start) throw ApiError.badRequest('End date must be on or after start date');
    try {
      await transaction(async (tx) => {
        await inventoryModel.lock(itemId, tx);
        await rentalBlockModel.create(
          {
            inventoryItemId: itemId,
            kind: 'MAINTENANCE',
            status: 'ACTIVE',
            blockedFrom: start,
            blockedTo: end,
            note: note ?? null,
          },
          tx,
        );
      });
    } catch (err) {
      const { isOverlapError } = await import('./availability.service.js');
      if (isOverlapError(err)) throw ApiError.conflict('These dates overlap an existing booking');
      throw err;
    }
    return rentalBlockModel.listMaintenance(itemId);
  },

  async unblockDates(userId, id, itemId, blockId) {
    await this.getOwn(userId, id);
    const res = await rentalBlockModel.releaseMaintenance(blockId, itemId);
    if (res.count === 0) throw ApiError.notFound('Block not found');
  },

  // ─────────────── public ───────────────

  /**
   * Public search. Only APPROVED products from APPROVED vendors in active cities.
   * The query never touches vendor columns and the serializer whitelists output fields.
   */
  async search(q) {
    const where = {
      status: 'APPROVED',
      vendor: { status: 'APPROVED' },
      city: { active: true, ...(q.city ? { slug: q.city } : {}) },
      ...(q.category ? { category: { slug: q.category } } : {}),
      ...(q.occasion ? { occasions: { has: q.occasion } } : {}),
      ...(q.color ? { color: { equals: q.color, mode: 'insensitive' } } : {}),
      ...(q.condition ? { condition: q.condition } : {}),
      ...(q.mode === 'BUY'
        ? { mode: { in: ['BUY', 'BOTH'] } }
        : q.mode === 'RENT'
          ? { mode: { in: ['RENT', 'BOTH'] } }
          : {}),
      ...(q.size
        ? { inventory: { some: { size: q.size, status: { in: ['AVAILABLE', 'RESERVED'] } } } }
        : {}),
      ...(q.q
        ? {
            OR: [
              { title: { contains: q.q, mode: 'insensitive' } },
              { description: { contains: q.q, mode: 'insensitive' } },
              { color: { contains: q.q, mode: 'insensitive' } },
              { fabric: { contains: q.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const priceField = q.mode === 'RENT' ? 'rentPricePaise' : 'salePricePaise';
    if (q.minPrice !== undefined || q.maxPrice !== undefined) {
      where[priceField] = {
        ...(q.minPrice !== undefined ? { gte: q.minPrice } : {}),
        ...(q.maxPrice !== undefined ? { lte: q.maxPrice } : {}),
      };
    }
    const orderBy =
      q.sort === 'price_asc'
        ? [{ [priceField]: 'asc' }]
        : q.sort === 'price_desc'
          ? [{ [priceField]: 'desc' }]
          : q.sort === 'rating'
            ? [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }]
            : [{ approvedAt: 'desc' }];
    return productModel.searchPublic({ where, orderBy, skip: q.skip, take: q.take });
  },

  async getPublic(slug) {
    const p = await productModel.findPublicBySlug(slug);
    if (!p) throw ApiError.notFound('Product not found');
    return p;
  },

  // ─────────────── admin review ───────────────

  listAdmin: (args) => productModel.listAdmin(args),

  async getAdmin(id) {
    const p = await productModel.findAdmin(id);
    if (!p) throw ApiError.notFound('Product not found');
    return p;
  },
};

/** Checklist every approval must satisfy (stored with the decision). */
export const REVIEW_CHECKLIST = [
  { key: 'imagesQuality', label: 'Photos are clear, well-lit and show the actual item' },
  {
    key: 'noBranding',
    label: 'No watermarks, logos, shop names, phone numbers or QR codes in photos',
  },
  { key: 'noContactInText', label: 'Title/description contain no contact details or shop names' },
  { key: 'matchesDescription', label: 'Photos match the category, colour, fabric and description' },
  { key: 'pricingReasonable', label: 'Sale/rent price and deposit look reasonable' },
  { key: 'sizeInfo', label: 'Sizes / measurements are provided' },
];

export const productReviewService = {
  /**
   * Approve, reject or request changes. Approvals require every checklist item to be ticked.
   * Every decision is audited and the vendor is notified.
   */
  async decide(id, { decision, reason, checklist }, ctx, notify) {
    const p = await productService.getAdmin(id);
    if (p.status !== 'PENDING_REVIEW')
      throw ApiError.conflict('This product is not awaiting review');
    if (decision === 'APPROVE') {
      const missing = REVIEW_CHECKLIST.filter((c) => !checklist?.[c.key]).map((c) => c.label);
      if (missing.length)
        throw ApiError.validation(
          missing.map((m) => ({ path: 'checklist', message: `Not confirmed: ${m}` })),
        );
      if (p.vendor.status !== 'APPROVED') throw ApiError.conflict('The vendor is not approved');
      if (p.images.length < MIN_IMAGES)
        throw ApiError.conflict(`At least ${MIN_IMAGES} images are required`);
    } else if (!reason) {
      throw ApiError.validation([{ path: 'reason', message: 'A reason is required' }]);
    }
    const status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    const rejectionReason =
      decision === 'REQUEST_CHANGES'
        ? `Changes requested: ${reason}`
        : decision === 'REJECT'
          ? reason
          : null;
    await productModel.update(id, {
      status,
      rejectionReason,
      reviewChecklist: checklist ?? undefined,
      reviewedById: ctx.actorId,
      ...(status === 'APPROVED' ? { approvedAt: new Date() } : {}),
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.PRODUCT_DECISION,
      entityType: 'product',
      entityId: id,
      metadata: { decision, reason: reason ?? null, checklist: checklist ?? null },
    });
    await notify?.(p, status, rejectionReason);
    return productService.getAdmin(id);
  },

  async setSuspended(id, suspended, reason, ctx) {
    const p = await productService.getAdmin(id);
    if (suspended && p.status !== 'APPROVED')
      throw ApiError.conflict('Only approved products can be suspended');
    if (!suspended && p.status !== 'SUSPENDED') throw ApiError.conflict('Product is not suspended');
    if (suspended && !reason)
      throw ApiError.validation([{ path: 'reason', message: 'A reason is required' }]);
    await productModel.update(id, {
      status: suspended ? 'SUSPENDED' : 'APPROVED',
      rejectionReason: suspended ? reason : null,
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.PRODUCT_STATUS,
      entityType: 'product',
      entityId: id,
      metadata: { from: p.status, to: suspended ? 'SUSPENDED' : 'APPROVED', reason },
    });
    return productService.getAdmin(id);
  },
};
