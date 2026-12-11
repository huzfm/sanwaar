import { applyBps, assertPaise } from '#src/utils/money.js';

/**
 * Pure pricing functions. The server is the only place amounts are computed; clients never
 * send prices, fees or totals. All values are integer paise; rates are basis points.
 */
export const pricing = {
  /** Rent for `days` given a price quoted per `periodDays` (linear, rounded to the paisa). */
  rentFor(product, days) {
    assertPaise(product.rentPricePaise);
    const period = product.rentPeriodDays || 1;
    return Math.round((product.rentPricePaise * days) / period);
  },

  /**
   * GST rate for an HSN code and price. `hsnRates` entries may have `minPricePaise` thresholds
   * (e.g. apparel slabs); the highest threshold not above the price wins. CA to confirm rates.
   */
  taxRateBps(taxSettings, hsn, pricePaise) {
    const rows = (taxSettings.hsnRates ?? []).filter(
      (r) => r.hsn === hsn && (r.minPricePaise ?? 0) <= pricePaise,
    );
    rows.sort((a, b) => (b.minPricePaise ?? 0) - (a.minPricePaise ?? 0));
    return rows[0]?.rateBps ?? taxSettings.defaultGoodsRateBps ?? 0;
  },

  /**
   * Split a price into taxable value + tax. With tax-inclusive pricing the customer price is
   * unchanged; otherwise tax is added on top. Returns the final customer price too.
   */
  tax(pricePaise, rateBps, inclusive) {
    if (!rateBps) return { unitPricePaise: pricePaise, taxableValuePaise: pricePaise, taxPaise: 0 };
    if (inclusive) {
      const taxable = Math.round((pricePaise * 10_000) / (10_000 + rateBps));
      return {
        unitPricePaise: pricePaise,
        taxableValuePaise: taxable,
        taxPaise: pricePaise - taxable,
      };
    }
    const tax = applyBps(pricePaise, rateBps);
    return { unitPricePaise: pricePaise + tax, taxableValuePaise: pricePaise, taxPaise: tax };
  },

  /** Commission on the taxable value; the remainder is payable to the vendor/artist. */
  commission(taxableValuePaise, bps) {
    const commissionPaise = applyBps(taxableValuePaise, bps);
    return { commissionPaise, payablePaise: taxableValuePaise - commissionPaise };
  },

  /** Late fee: per-day bps of the daily rent, capped at `maxDays`. */
  lateFee(product, lateDays, rentalSettings) {
    if (lateDays <= 0) return 0;
    const daily = Math.round(product.rentPricePaise / (product.rentPeriodDays || 1));
    return (
      applyBps(daily, rentalSettings.lateFeePerDayBps) *
      Math.min(lateDays, rentalSettings.maxLateFeeDays)
    );
  },

  /** Line for an order item (buy or rent). */
  line({ product, mode, rentDays, vendorCommissionBps, taxSettings, inclusive }) {
    const base = mode === 'BUY' ? product.salePricePaise : this.rentFor(product, rentDays);
    const hsn = product.hsnCode ?? product.category?.hsnCode ?? null;
    const rateBps = this.taxRateBps(taxSettings, hsn, base);
    const t = this.tax(base, rateBps, inclusive);
    const c = this.commission(t.taxableValuePaise, vendorCommissionBps);
    return {
      basePaise: base,
      ...t,
      taxRateBps: rateBps,
      hsnCode: hsn,
      commissionBps: vendorCommissionBps,
      commissionPaise: c.commissionPaise,
      vendorPayablePaise: c.payablePaise,
      depositPaise: mode === 'RENT' ? (product.securityDepositPaise ?? 0) : 0,
    };
  },

  /**
   * COD split. With COD, an optional advance (bps of goods value) and — unless cash deposits
   * are allowed — the full security deposit are collected online before confirmation.
   */
  codSplit({ totalPaise, depositPaise, codSettings }) {
    const goods = totalPaise - depositPaise;
    const advance = applyBps(goods, codSettings.advanceBps);
    const depositOnline = codSettings.allowCashDeposit ? 0 : depositPaise;
    const online = advance + depositOnline;
    return { onlinePayablePaise: online, codPayablePaise: totalPaise - online };
  },
};
