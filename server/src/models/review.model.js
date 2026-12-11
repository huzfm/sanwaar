import { db } from './db.js';

export const reviewModel = {
  create: (data, c = db) => c.review.create({ data }),
  findById: (id, c = db) => c.review.findUnique({ where: { id } }),
  listPublic: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.review.findMany({
        where: { ...where, status: 'PUBLISHED' },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { firstName: true } } },
      }),
      c.review.count({ where: { ...where, status: 'PUBLISHED' } }),
    ]),
  listAdmin: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.review.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { firstName: true, lastName: true } },
          product: { select: { title: true } },
          artist: { select: { displayName: true } },
        },
      }),
      c.review.count({ where }),
    ]),
  update: (id, data, c = db) => c.review.update({ where: { id }, data }),
  aggregate: (where, c = db) =>
    c.review.aggregate({
      where: { ...where, status: 'PUBLISHED' },
      _avg: { rating: true },
      _count: true,
    }),
};

export const wishlistModel = {
  list: (userId, c = db) =>
    c.wishlistItem.findMany({
      where: { userId, product: { status: 'APPROVED' } },
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          include: {
            images: { orderBy: { sortOrder: 'asc' }, take: 2 },
            category: true,
            city: true,
          },
        },
      },
    }),
  ids: (userId, c = db) =>
    c.wishlistItem.findMany({ where: { userId }, select: { productId: true } }),
  add: (userId, productId, c = db) =>
    c.wishlistItem.upsert({
      where: { userId_productId: { userId, productId } },
      create: { userId, productId },
      update: {},
    }),
  remove: (userId, productId, c = db) =>
    c.wishlistItem.deleteMany({ where: { userId, productId } }),
};
