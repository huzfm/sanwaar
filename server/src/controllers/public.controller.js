import { productService } from '#src/services/product.service.js';
import { availabilityService } from '#src/services/availability.service.js';
import { categoryService } from '#src/services/category.service.js';
import { cityService } from '#src/services/city.service.js';
import { artistService } from '#src/services/artist.service.js';
import { reviewService } from '#src/services/review.service.js';
import { settingsService } from '#src/services/settings.service.js';
import {
  assertNoVendorFields,
  serializeArtistCard,
  serializeArtistDetail,
  serializeCategory,
  serializeCity,
  serializeProductCard,
  serializeProductDetail,
  serializeReviewPublic,
} from '#src/serializers/public.serializer.js';
import { pageMeta } from '#src/utils/pagination.js';
import { sendSuccess } from '#src/utils/response.js';
import { ok, page, p, q } from './helpers.js';

/** Public catalogue endpoints. Every response passes the vendor-field guard. */
const safe = (res, data, status, meta) =>
  sendSuccess(res, assertNoVendorFields(data), status, meta);

export const publicController = {
  cities: async (_req, res) => safe(res, (await cityService.listActive()).map(serializeCity)),
  pincode: async (req, res) => {
    const r = await cityService.checkPincode(p(req).pincode);
    safe(res, { serviceable: r.serviceable, city: r.city, deliveryFeePaise: r.deliveryFeePaise });
  },
  categories: async (_req, res) =>
    safe(res, (await categoryService.listActive()).map(serializeCategory)),

  search: async (req, res) => {
    const query = q(req);
    const [rows, total] = await productService.search({ ...query, ...page(req) });
    safe(res, rows.map(serializeProductCard), 200, pageMeta(query, total));
  },
  product: async (req, res) =>
    safe(res, serializeProductDetail(await productService.getPublic(p(req).slug))),
  availability: async (req, res) =>
    safe(res, await availabilityService.calendar(p(req).slug, q(req))),
  productReviews: async (req, res) => {
    const product = await productService.getPublic(p(req).slug);
    const [rows, total] = await reviewService.listForProduct(product.id, page(req));
    safe(res, rows.map(serializeReviewPublic), 200, pageMeta(q(req), total));
  },

  artists: async (req, res) => {
    const query = q(req);
    const [rows, total] = await artistService.listPublic({ ...query, ...page(req) });
    safe(res, rows.map(serializeArtistCard), 200, pageMeta(query, total));
  },
  artist: async (req, res) =>
    safe(res, serializeArtistDetail(await artistService.getPublic(p(req).slug))),
  artistSlots: async (req, res) => {
    const a = await artistService.getPublic(p(req).slug);
    safe(res, await artistService.slots(a.id, q(req).serviceId, q(req).date));
  },
  artistReviews: async (req, res) => {
    const a = await artistService.getPublic(p(req).slug);
    const [rows, total] = await reviewService.listForArtist(a.id, page(req));
    safe(res, rows.map(serializeReviewPublic), 200, pageMeta(q(req), total));
  },

  /** Non-sensitive policy values the storefront shows to customers. */
  policies: async (_req, res) => {
    const [cod, returns, artist, rental, checkout] = await Promise.all(
      ['cod', 'returns', 'artist', 'rental', 'checkout'].map((k) => settingsService.get(k)),
    );
    ok(res, {
      cod: {
        enabled: cod.enabled,
        maxOrderValuePaise: cod.maxOrderValuePaise,
        newCustomerMaxOrderValuePaise: cod.newCustomerMaxOrderValuePaise,
        advanceBps: cod.advanceBps,
        depositOnlineOnly: !cod.allowCashDeposit,
      },
      returns: {
        allowBuyReturns: returns.allowBuyReturns,
        windowDays: returns.buyReturnWindowDays,
      },
      rental: {
        minLeadDays: rental.minLeadDays,
        maxAdvanceDays: rental.maxAdvanceDays,
        lateFeePerDayBps: rental.lateFeePerDayBps,
      },
      artist: { cancellationTiers: artist.cancellationTiers, minLeadHours: artist.minLeadHours },
      checkout: { holdMinutes: checkout.holdMinutes, pricesIncludeTax: checkout.pricesIncludeTax },
    });
  },
};
