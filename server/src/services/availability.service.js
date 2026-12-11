import { inventoryModel, rentalBlockModel } from '#src/models/inventory.model.js';
import { productModel } from '#src/models/product.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { DAY, addDays, istDayStart, toIstYmd } from '#src/utils/dates.js';
import { settingsService } from './settings.service.js';

const OVERLAP_CONSTRAINT = 'rental_blocks_no_overlap';

/** True when a DB error is the exclusion-constraint violation (SQLSTATE 23P01). */
export function isOverlapError(err) {
  const text = `${err?.message ?? ''} ${JSON.stringify(err?.meta ?? {})}`;
  return (
    text.includes('23P01') ||
    text.includes(OVERLAP_CONSTRAINT) ||
    text.includes('exclusion constraint')
  );
}

/**
 * Rental availability. A booking blocks [rentalStart - bufferBefore, rentalEnd + bufferAfter +
 * product.cleaningBufferDays) on ONE physical unit. Overlaps are impossible at the DB level
 * (exclusion constraint); this service adds row locking and friendly pre-checks.
 */
export const availabilityService = {
  async rangeFor(product, startYmd, days) {
    const rental = await settingsService.get('rental');
    const rentalStart = istDayStart(startYmd);
    const rentalEnd = addDays(rentalStart, days);
    return {
      rentalStart,
      rentalEnd,
      blockedFrom: addDays(rentalStart, -rental.bufferBeforeDays),
      blockedTo: addDays(rentalEnd, rental.bufferAfterDays + (product.cleaningBufferDays ?? 0)),
    };
  },

  /** Validate the requested start date and duration against product and global rules. */
  async validateRequest(product, startYmd, days) {
    if (product.mode === 'BUY') throw ApiError.badRequest('This item is not available for rent');
    const allowed = product.rentalDurations?.length
      ? product.rentalDurations
      : [product.rentPeriodDays];
    if (!allowed.includes(days))
      throw ApiError.validation([
        { path: 'rentDays', message: `Choose one of: ${allowed.join(', ')} days` },
      ]);
    const rental = await settingsService.get('rental');
    const start = istDayStart(startYmd);
    const today = istDayStart(toIstYmd(new Date()));
    if (start < addDays(today, rental.minLeadDays)) {
      throw ApiError.validation([
        {
          path: 'rentStart',
          message: `Rentals must start at least ${rental.minLeadDays} days from today`,
        },
      ]);
    }
    if (start > addDays(today, rental.maxAdvanceDays)) {
      throw ApiError.validation([
        {
          path: 'rentStart',
          message: `Rentals can be booked up to ${rental.maxAdvanceDays} days ahead`,
        },
      ]);
    }
  },

  /** Rentable units of a product in a size (not sold/retired). */
  async unitsFor(productId, size) {
    const units = await inventoryModel.listForProduct(productId);
    return units.filter((u) => u.size === size && u.status !== 'SOLD' && u.status !== 'RETIRED');
  },

  /** Pick a unit of `size` that is free for the range (pre-check; the DB constraint is final). */
  async pickUnit(product, size, startYmd, days, excludeIds = []) {
    const units = (await this.unitsFor(product.id, size)).filter((u) => !excludeIds.includes(u.id));
    if (!units.length) return null;
    const range = await this.rangeFor(product, startYmd, days);
    const blocks = await rentalBlockModel.activeForItems(
      units.map((u) => u.id),
      range.blockedFrom,
      range.blockedTo,
    );
    const now = new Date();
    const busy = new Set(
      blocks
        .filter((b) => b.status === 'ACTIVE' || !b.heldUntil || b.heldUntil > now)
        .map((b) => b.inventoryItemId),
    );
    return units.find((u) => !busy.has(u.id)) ?? null;
  },

  /**
   * Reserve a unit inside a transaction: lock the unit row, then insert a HELD block.
   * Concurrent requests for the same unit serialize on the lock; the exclusion constraint
   * rejects any overlap that still slips through.
   */
  async hold(tx, { product, inventoryItemId, startYmd, days, orderItemId, heldUntil }) {
    const locked = await inventoryModel.lock(inventoryItemId, tx);
    if (!locked.length || ['SOLD', 'RETIRED'].includes(locked[0].status))
      throw ApiError.conflict('This size is no longer available');
    const range = await this.rangeFor(product, startYmd, days);
    // Clear stale holds on this unit that overlap, so an expired unpaid hold never blocks a buyer.
    await tx.rentalBlock.updateMany({
      where: {
        inventoryItemId,
        status: 'HELD',
        heldUntil: { lt: new Date() },
        blockedFrom: { lt: range.blockedTo },
        blockedTo: { gt: range.blockedFrom },
      },
      data: { status: 'RELEASED' },
    });
    try {
      await rentalBlockModel.create(
        { inventoryItemId, orderItemId, kind: 'RENTAL', status: 'HELD', heldUntil, ...range },
        tx,
      );
    } catch (err) {
      if (isOverlapError(err))
        throw ApiError.conflict(
          'These dates were just booked by someone else. Please pick other dates.',
        );
      throw err;
    }
    return range;
  },

  /**
   * Calendar for the product page: for each day in the window, whether a rental of `days`
   * starting that day can be served by any unit of `size`.
   */
  async calendar(slug, { size, days, from, to }) {
    const product = await productModel.findPublicBySlug(slug);
    if (!product) throw ApiError.notFound('Product not found');
    if (product.mode === 'BUY') throw ApiError.badRequest('This item is not available for rent');
    const duration = days ?? product.rentPeriodDays;
    const rental = await settingsService.get('rental');
    const units = (product.inventory ?? []).filter(
      (u) => u.size === size && u.status !== 'SOLD' && u.status !== 'RETIRED',
    );

    const today = istDayStart(toIstYmd(new Date()));
    const minStart = addDays(today, rental.minLeadDays);
    const maxStart = addDays(today, rental.maxAdvanceDays);
    const winFrom = from ? istDayStart(from) : today;
    const winTo = to ? istDayStart(to) : addDays(winFrom, 90);
    if (winTo.getTime() - winFrom.getTime() > 120 * DAY)
      throw ApiError.badRequest('Window too large (max 120 days)');

    const before = rental.bufferBeforeDays * DAY;
    const after = (duration + rental.bufferAfterDays + (product.cleaningBufferDays ?? 0)) * DAY;
    const blocks = units.length
      ? await rentalBlockModel.activeForItems(
          units.map((u) => u.id),
          new Date(winFrom.getTime() - before),
          new Date(winTo.getTime() + after),
        )
      : [];
    const now = new Date();
    const live = blocks.filter((b) => b.status === 'ACTIVE' || !b.heldUntil || b.heldUntil > now);
    const byUnit = new Map(units.map((u) => [u.id, []]));
    for (const b of live) byUnit.get(b.inventoryItemId)?.push(b);

    const result = [];
    for (let d = winFrom; d < winTo; d = addDays(d, 1)) {
      const from_ = d.getTime() - before;
      const to_ = d.getTime() + after;
      const inWindow = d >= minStart && d <= maxStart;
      const free =
        inWindow &&
        units.some((u) =>
          byUnit
            .get(u.id)
            .every((b) => b.blockedTo.getTime() <= from_ || b.blockedFrom.getTime() >= to_),
        );
      result.push({ date: toIstYmd(d), available: free });
    }
    return {
      size,
      rentDays: duration,
      minStart: toIstYmd(minStart),
      maxStart: toIstYmd(maxStart),
      days: result,
    };
  },
};
