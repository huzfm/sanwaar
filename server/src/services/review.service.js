import { reviewModel, wishlistModel } from '#src/models/review.model.js';
import { productModel } from '#src/models/product.model.js';
import { artistModel } from '#src/models/artist.model.js';
import { db } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { auditService, AUDIT } from './audit.service.js';

const REVIEWABLE_ITEM = [
  'DELIVERED',
  'RETURN_SCHEDULED',
  'PICKED_UP',
  'RETURN_QC',
  'RETURNED_TO_VENDOR',
  'COMPLETED',
];

async function refreshProductRating(productId) {
  const agg = await reviewModel.aggregate({ productId });
  await productModel.updateRating(productId, agg._avg.rating ?? 0, agg._count);
}
async function refreshArtistRating(artistId) {
  const agg = await reviewModel.aggregate({ artistId });
  await artistModel.update(artistId, { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count });
}

export const reviewService = {
  listForProduct: (productId, page) => reviewModel.listPublic({ where: { productId }, ...page }),
  listForArtist: (artistId, page) => reviewModel.listPublic({ where: { artistId }, ...page }),

  /** Only verified purchasers/renters can review, once per order item. */
  async reviewOrderItem(userId, { orderItemId, rating, title, body }) {
    const item = await db.orderItem.findFirst({
      where: { id: orderItemId, order: { customerId: userId } },
    });
    if (!item) throw ApiError.notFound('Item not found');
    if (!REVIEWABLE_ITEM.includes(item.status))
      throw ApiError.conflict('You can review after delivery');
    const r = await reviewModel
      .create({ userId, productId: item.productId, orderItemId, rating, title, body })
      .catch((err) => {
        if (err?.code === 'P2002') throw ApiError.conflict('You have already reviewed this item');
        throw err;
      });
    await refreshProductRating(item.productId);
    return r;
  },

  async reviewBooking(userId, { bookingId, rating, title, body }) {
    const b = await db.artistBooking.findFirst({ where: { id: bookingId, customerId: userId } });
    if (!b) throw ApiError.notFound('Booking not found');
    if (b.status !== 'COMPLETED') throw ApiError.conflict('You can review after the appointment');
    const r = await reviewModel
      .create({ userId, artistId: b.artistId, bookingId, rating, title, body })
      .catch((err) => {
        if (err?.code === 'P2002')
          throw ApiError.conflict('You have already reviewed this booking');
        throw err;
      });
    await refreshArtistRating(b.artistId);
    return r;
  },

  listAdmin: (args) => reviewModel.listAdmin(args),

  async moderate(id, status, ctx) {
    const r = await reviewModel.findById(id);
    if (!r) throw ApiError.notFound('Review not found');
    await reviewModel.update(id, { status });
    if (r.productId) await refreshProductRating(r.productId);
    if (r.artistId) await refreshArtistRating(r.artistId);
    await auditService.record({
      ...ctx,
      action: AUDIT.REVIEW_MODERATED,
      entityType: 'review',
      entityId: id,
      metadata: { status },
    });
  },
};

export const wishlistService = {
  list: (userId) => wishlistModel.list(userId),
  ids: async (userId) => (await wishlistModel.ids(userId)).map((r) => r.productId),
  async add(userId, productId) {
    if (!(await productModel.findPublicById(productId)))
      throw ApiError.notFound('Product not found');
    await wishlistModel.add(userId, productId);
  },
  remove: (userId, productId) => wishlistModel.remove(userId, productId),
};
