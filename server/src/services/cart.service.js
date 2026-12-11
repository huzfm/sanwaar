import { cartModel } from '#src/models/cart.model.js';
import { productModel } from '#src/models/product.model.js';
import { inventoryModel, rentalBlockModel } from '#src/models/inventory.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { istDayStart, toIstYmd } from '#src/utils/dates.js';
import { availabilityService } from './availability.service.js';
import { settingsService } from './settings.service.js';
import { pricing } from './pricing.service.js';

/** Find a unit of `size` that can be sold now (available and no upcoming rentals). */
async function pickBuyUnit(productId, size, excludeIds = []) {
  const units = (await inventoryModel.listForProduct(productId)).filter(
    (u) =>
      u.size === size &&
      !excludeIds.includes(u.id) &&
      (u.status === 'AVAILABLE' ||
        (u.status === 'RESERVED' && u.reservedUntil && u.reservedUntil < new Date())),
  );
  for (const u of units) if (!(await rentalBlockModel.hasFutureActive(u.id))) return u;
  return null;
}

export const cartService = {
  pickBuyUnit,

  /** Cart with server-computed indicative prices and availability per line. */
  async get(userId) {
    const cart = await cartModel.getOrCreate(userId);
    const [tax, checkout] = await Promise.all([
      settingsService.get('tax'),
      settingsService.get('checkout'),
    ]);
    const lines = [];
    for (const ci of cart.items) {
      const p = ci.product;
      let issue = null;
      if (p.status !== 'APPROVED') issue = 'This item is no longer available';
      else if (ci.mode === 'BUY' && ci.inventoryItem.status === 'SOLD')
        issue = 'This item has been sold';
      else if (
        ci.mode === 'RENT' &&
        ci.rentStart &&
        istDayStart(toIstYmd(ci.rentStart)) < istDayStart(toIstYmd(new Date()))
      )
        issue = 'Rental dates are in the past';
      const line = issue
        ? null
        : pricing.line({
            product: p,
            mode: ci.mode,
            rentDays: ci.rentDays,
            vendorCommissionBps: 0,
            taxSettings: tax,
            inclusive: checkout.pricesIncludeTax,
          });
      lines.push({
        item: ci,
        pricing: {
          unitPricePaise: line?.unitPricePaise ?? null,
          depositPaise: line?.depositPaise ?? 0,
          available: !issue,
          issue,
        },
      });
    }
    const subtotal = lines.reduce((s, l) => s + (l.pricing.unitPricePaise ?? 0), 0);
    const deposit = lines.reduce(
      (s, l) => s + (l.pricing.available ? l.pricing.depositPaise : 0),
      0,
    );
    return { cart, lines, totals: { itemsSubtotalPaise: subtotal, depositPaise: deposit } };
  },

  async add(userId, { productId, size, mode, rentStart, rentDays }) {
    const product = await productModel.findPublicById(productId);
    if (!product) throw ApiError.notFound('Product not found');
    if (mode === 'BUY' && product.mode === 'RENT')
      throw ApiError.badRequest('This item is only available for rent');
    if (mode === 'RENT' && product.mode === 'BUY')
      throw ApiError.badRequest('This item is only available to buy');
    const checkout = await settingsService.get('checkout');
    const cart = await cartModel.getOrCreate(userId);
    if (cart.items.length >= checkout.maxItemsPerOrder)
      throw ApiError.badRequest(`Your bag can hold up to ${checkout.maxItemsPerOrder} items`);
    const inBag = cart.items.map((i) => i.inventoryItemId);

    let unit;
    if (mode === 'BUY') {
      unit = await pickBuyUnit(productId, size, inBag);
      if (!unit) throw ApiError.conflict('This size is not available to buy right now');
    } else {
      await availabilityService.validateRequest(product, rentStart, rentDays);
      unit = await availabilityService.pickUnit(product, size, rentStart, rentDays, inBag);
      if (!unit) throw ApiError.conflict('This size is not available for the selected dates');
    }
    await cartModel.addItem({
      cartId: cart.id,
      productId,
      inventoryItemId: unit.id,
      mode,
      rentStart: mode === 'RENT' ? istDayStart(rentStart) : null,
      rentDays: mode === 'RENT' ? rentDays : null,
    });
    return this.get(userId);
  },

  async remove(userId, itemId) {
    const cart = await cartModel.getOrCreate(userId);
    const res = await cartModel.removeItem(itemId, cart.id);
    if (res.count === 0) throw ApiError.notFound('Item not in your bag');
    return this.get(userId);
  },

  async clearItems(cartId, ids, tx) {
    await cartModel.removeItems(cartId, ids, tx);
  },
};
