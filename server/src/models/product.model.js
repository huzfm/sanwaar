import { db } from './db.js';

const imagesOrdered = { orderBy: { sortOrder: 'asc' } };

/**
 * Public queries NEVER include the vendor relation. Vendor/admin queries are separate functions.
 */
export const productModel = {
  // ── public ──
  searchPublic: ({ where, orderBy, skip, take }, c = db) =>
    Promise.all([
      c.product.findMany({
        where,
        orderBy,
        skip,
        take,
        include: { images: { ...imagesOrdered, take: 2 }, category: true, city: true },
      }),
      c.product.count({ where }),
    ]),
  findPublicBySlug: (slug, c = db) =>
    c.product.findFirst({
      where: { slug, status: 'APPROVED' },
      include: {
        images: imagesOrdered,
        category: true,
        city: true,
        inventory: {
          where: { status: { in: ['AVAILABLE', 'RESERVED'] } },
          orderBy: { size: 'asc' },
        },
      },
    }),
  findPublicById: (id, c = db) =>
    c.product.findFirst({
      where: { id, status: 'APPROVED' },
      include: { images: imagesOrdered, category: true, city: true },
    }),

  // ── vendor (always scoped by vendorId) ──
  listForVendor: ({ vendorId, where = {}, skip, take }, c = db) =>
    Promise.all([
      c.product.findMany({
        where: { ...where, vendorId },
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        include: {
          images: { ...imagesOrdered, take: 1 },
          category: true,
          _count: { select: { inventory: true } },
        },
      }),
      c.product.count({ where: { ...where, vendorId } }),
    ]),
  findForVendor: (id, vendorId, c = db) =>
    c.product.findFirst({
      where: { id, vendorId },
      include: {
        images: imagesOrdered,
        category: true,
        inventory: {
          orderBy: { size: 'asc' },
          include: {
            blocks: {
              where: { status: { in: ['HELD', 'ACTIVE'] }, blockedTo: { gt: new Date() } },
              orderBy: { blockedFrom: 'asc' },
            },
          },
        },
      },
    }),

  // ── admin ──
  listAdmin: ({ where, skip, take, orderBy = { updatedAt: 'desc' } }, c = db) =>
    Promise.all([
      c.product.findMany({
        where,
        skip,
        take,
        orderBy,
        include: {
          images: { ...imagesOrdered, take: 1 },
          category: true,
          city: true,
          vendor: { select: { id: true, vendorCode: true, businessName: true } },
        },
      }),
      c.product.count({ where }),
    ]),
  findAdmin: (id, c = db) =>
    c.product.findUnique({
      where: { id },
      include: {
        images: imagesOrdered,
        category: true,
        city: true,
        inventory: true,
        vendor: { select: { id: true, vendorCode: true, businessName: true, status: true } },
      },
    }),

  findById: (id, c = db) => c.product.findUnique({ where: { id } }),
  create: (data, c = db) => c.product.create({ data }),
  update: (id, data, c = db) => c.product.update({ where: { id }, data }),
  updateRating: (id, ratingAvg, ratingCount, c = db) =>
    c.product.update({ where: { id }, data: { ratingAvg, ratingCount } }),
  facets: (where, c = db) =>
    Promise.all([
      c.product.groupBy({ by: ['color'], where, _count: true }),
      c.product.groupBy({ by: ['categoryId'], where, _count: true }),
    ]),
};

export const productImageModel = {
  listForProduct: (productId, c = db) =>
    c.productImage.findMany({ where: { productId }, ...imagesOrdered }),
  count: (productId, c = db) => c.productImage.count({ where: { productId } }),
  create: (data, c = db) => c.productImage.create({ data }),
  deleteForProduct: (id, productId, c = db) =>
    c.productImage.deleteMany({ where: { id, productId } }),
  reorder: async (productId, ids, c = db) => {
    for (const [i, id] of ids.entries()) {
      await c.productImage.updateMany({ where: { id, productId }, data: { sortOrder: i } });
    }
  },
};

/** Checkout-only loader (server side). Includes vendor commercial fields; never serialised to customers. */
productModel.findForCheckout = (id, c = db) =>
  c.product.findUnique({
    where: { id },
    include: {
      category: true,
      images: { orderBy: { sortOrder: 'asc' }, take: 1 },
      vendor: {
        select: {
          id: true,
          userId: true,
          status: true,
          commissionBps: true,
          cityId: true,
          address: true,
          razorpayLinkedAccountId: true,
          businessName: true,
          phone: true,
        },
      },
    },
  });
