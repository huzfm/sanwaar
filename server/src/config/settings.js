import { z } from 'zod';

/**
 * Admin-editable settings. Each key has a zod schema and a default; the settings service
 * merges stored values over defaults and validates on write. Money in paise, rates in bps.
 * Defaults are placeholders for the business (and a CA for tax) to confirm.
 */
const paise = z.number().int().min(0);
const bps = z.number().int().min(0).max(10_000);

export const SETTINGS = {
  commission: {
    schema: z.object({ vendorDefaultBps: bps, artistDefaultBps: bps }),
    default: { vendorDefaultBps: 1500, artistDefaultBps: 1500 },
  },
  rental: {
    schema: z.object({
      bufferBeforeDays: z.number().int().min(0).max(14),
      bufferAfterDays: z.number().int().min(0).max(14),
      minLeadDays: z.number().int().min(0).max(30),
      maxAdvanceDays: z.number().int().min(1).max(365),
      lateFeePerDayBps: bps,
      maxLateFeeDays: z.number().int().min(0).max(60),
    }),
    default: {
      bufferBeforeDays: 2,
      bufferAfterDays: 1,
      minLeadDays: 3,
      maxAdvanceDays: 180,
      lateFeePerDayBps: 2000,
      maxLateFeeDays: 15,
    },
  },
  checkout: {
    schema: z.object({
      holdMinutes: z.number().int().min(5).max(60),
      defaultDeliveryFeePaise: paise,
      pricesIncludeTax: z.boolean(),
      maxItemsPerOrder: z.number().int().min(1).max(20),
    }),
    default: {
      holdMinutes: 10,
      defaultDeliveryFeePaise: 0,
      pricesIncludeTax: true,
      maxItemsPerOrder: 6,
    },
  },
  cod: {
    schema: z.object({
      enabled: z.boolean(),
      maxOrderValuePaise: paise,
      newCustomerMaxOrderValuePaise: paise,
      newCustomerCompletedOrders: z.number().int().min(0),
      advanceBps: bps,
      requireDeliveryOtp: z.boolean(),
      allowCashDeposit: z.boolean(),
    }),
    default: {
      enabled: true,
      maxOrderValuePaise: 2_500_000,
      newCustomerMaxOrderValuePaise: 1_000_000,
      newCustomerCompletedOrders: 1,
      advanceBps: 0,
      requireDeliveryOtp: true,
      allowCashDeposit: false,
    },
  },
  returns: {
    schema: z.object({
      allowBuyReturns: z.boolean(),
      buyReturnWindowDays: z.number().int().min(0).max(30),
      returnableConditions: z.array(z.enum(['NEW', 'LIKE_NEW', 'USED'])),
    }),
    default: {
      allowBuyReturns: true,
      buyReturnWindowDays: 7,
      returnableConditions: ['NEW', 'LIKE_NEW'],
    },
  },
  artist: {
    schema: z.object({
      slotIntervalMinutes: z.number().int().min(15).max(120),
      minLeadHours: z.number().int().min(0).max(240),
      maxAdvanceDays: z.number().int().min(1).max(365),
      holdMinutes: z.number().int().min(5).max(60),
      cancellationTiers: z
        .array(z.object({ hoursBefore: z.number().int().min(0), refundBps: bps }))
        .min(1),
    }),
    default: {
      slotIntervalMinutes: 30,
      minLeadHours: 24,
      maxAdvanceDays: 180,
      holdMinutes: 10,
      cancellationTiers: [
        { hoursBefore: 72, refundBps: 10_000 },
        { hoursBefore: 24, refundBps: 5_000 },
        { hoursBefore: 0, refundBps: 0 },
      ],
    },
  },
  tax: {
    schema: z.object({
      sellerLegalName: z.string(),
      sellerGstin: z.string(),
      sellerAddress: z.string(),
      sellerStateCode: z.string(),
      defaultGoodsRateBps: bps,
      servicesRateBps: bps,
      hsnRates: z.array(
        z.object({ hsn: z.string(), rateBps: bps, minPricePaise: paise.optional() }),
      ),
    }),
    default: {
      sellerLegalName: 'Sanwaar (legal entity TBD)',
      sellerGstin: '',
      sellerAddress: '',
      sellerStateCode: '',
      defaultGoodsRateBps: 0,
      servicesRateBps: 0,
      hsnRates: [],
    },
  },
  risk: {
    schema: z.object({
      maxFailedPaymentsPerDay: z.number().int().min(1),
      maxCancellationsPer30Days: z.number().int().min(1),
      autoBlockCodOnFlags: z.boolean(),
    }),
    default: {
      maxFailedPaymentsPerDay: 3,
      maxCancellationsPer30Days: 3,
      autoBlockCodOnFlags: false,
    },
  },
  payout: {
    schema: z.object({ minPayoutPaise: paise, buyHoldDaysAfterDelivery: z.number().int().min(0) }),
    default: { minPayoutPaise: 50_000, buyHoldDaysAfterDelivery: 0 },
  },
  privacy: {
    schema: z.object({
      termsVersion: z.string(),
      privacyVersion: z.string(),
      deletedAccountPurgeDays: z.number().int().min(0),
      otpRetentionDays: z.number().int().min(1),
      auditRetentionDays: z.number().int().min(365),
    }),
    default: {
      termsVersion: '2026-11-01',
      privacyVersion: '2026-11-01',
      deletedAccountPurgeDays: 30,
      otpRetentionDays: 7,
      auditRetentionDays: 2555,
    },
  },
};

/** Keys only SUPER_ADMIN may change. */
export const SYSTEM_SETTING_KEYS = new Set(['tax', 'privacy']);
