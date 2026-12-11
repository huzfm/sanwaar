/**
 * Customer-facing DTOs. STRICT WHITELIST: never spread DB rows and never include
 * vendor fields (vendorId, vendor, sku, businessName, phone, email, address, GSTIN, logo).
 * The vendor-anonymity checks in tests/ and `assertNoVendorFields` rely on this.
 */
export const VENDOR_FIELD_DENYLIST = [
  'vendorId',
  'vendor',
  'vendorCode',
  'businessName',
  'contactName',
  'gstin',
  'gstinEnc',
  'sku',
  'razorpayLinkedAccountId',
  'vendorPayablePaise',
  'commissionBps',
  'commissionPaise',
  'vendorAdjustmentPaise',
  'razorpayTransferId',
  'reviewChecklist',
  'rejectionReason',
  'reviewedById',
];

/** Defence in depth: throw in non-production if a customer payload carries a vendor field. */
export function assertNoVendorFields(payload, path = '$') {
  if (process.env.NODE_ENV === 'production' || payload === null || typeof payload !== 'object')
    return payload;
  for (const [k, v] of Object.entries(payload)) {
    if (VENDOR_FIELD_DENYLIST.includes(k)) throw new Error(`Vendor field "${k}" leaked at ${path}`);
    if (v && typeof v === 'object') assertNoVendorFields(v, `${path}.${k}`);
  }
  return payload;
}

const image = (i) => ({ id: i.id, url: i.url, width: i.width, height: i.height });
const portfolio = (p) =>
  (Array.isArray(p) ? p : [])
    .filter((i) => i?.url)
    .map((i) => ({ url: i.url, width: i.width ?? null, height: i.height ?? null }));
const category = (c) => (c ? { id: c.id, name: c.name, slug: c.slug } : null);
const city = (c) => (c ? { id: c.id, name: c.name, slug: c.slug, state: c.state } : null);

export const serializeCategory = (c) => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  parentId: c.parentId ?? null,
});
export const serializeCity = (c) => ({ id: c.id, name: c.name, slug: c.slug, state: c.state });

export const serializeProductCard = (p) => ({
  id: p.id,
  slug: p.slug,
  title: p.title,
  category: category(p.category),
  city: city(p.city),
  mode: p.mode,
  condition: p.condition,
  color: p.color,
  salePricePaise: p.mode === 'RENT' ? null : p.salePricePaise,
  rentPricePaise: p.mode === 'BUY' ? null : p.rentPricePaise,
  rentPeriodDays: p.mode === 'BUY' ? null : p.rentPeriodDays,
  securityDepositPaise: p.mode === 'BUY' ? null : p.securityDepositPaise,
  images: (p.images ?? []).map(image),
  rating: { average: Math.round((p.ratingAvg ?? 0) * 10) / 10, count: p.ratingCount ?? 0 },
  verified: true,
});

export const serializeProductDetail = (p) => {
  const sizes = new Map();
  for (const item of p.inventory ?? []) {
    const s = sizes.get(item.size) ?? {
      size: item.size,
      label: item.label ?? null,
      availableToBuy: false,
      rentable: false,
    };
    if (item.status === 'AVAILABLE') s.availableToBuy = s.availableToBuy || p.mode !== 'RENT';
    if (item.status !== 'SOLD' && item.status !== 'RETIRED')
      s.rentable = s.rentable || p.mode !== 'BUY';
    sizes.set(item.size, s);
  }
  return {
    ...serializeProductCard(p),
    description: p.description,
    occasions: p.occasions ?? [],
    fabric: p.fabric ?? null,
    work: p.work ?? null,
    gender: p.gender ?? null,
    sizeChart: p.sizeChart ?? null,
    measurements: p.measurements ?? null,
    rentalDurations:
      p.mode === 'BUY' ? [] : p.rentalDurations?.length ? p.rentalDurations : [p.rentPeriodDays],
    alterationRules: p.alterationRules ?? null,
    sizes: [...sizes.values()],
  };
};

export const serializeReviewPublic = (r) => ({
  id: r.id,
  rating: r.rating,
  title: r.title ?? null,
  body: r.body ?? null,
  author: r.user?.firstName ? `${r.user.firstName}` : 'Sanwaar customer',
  createdAt: r.createdAt,
});

export const serializeArtistService = (s) => ({
  id: s.id,
  name: s.name,
  description: s.description ?? null,
  type: s.type,
  durationMinutes: s.durationMinutes,
  pricePaise: s.pricePaise,
});

export const serializeArtistCard = (a) => ({
  id: a.id,
  slug: a.slug,
  displayName: a.displayName,
  type: a.type,
  city: city(a.city),
  travelRadiusKm: a.travelRadiusKm,
  startingPricePaise: a.services?.length ? Math.min(...a.services.map((s) => s.pricePaise)) : null,
  portfolio: portfolio(a.portfolio).slice(0, 4),
  rating: { average: Math.round((a.ratingAvg ?? 0) * 10) / 10, count: a.ratingCount ?? 0 },
});

export const serializeArtistDetail = (a) => ({
  ...serializeArtistCard(a),
  bio: a.bio ?? null,
  portfolio: portfolio(a.portfolio),
  offersStudio: Boolean(a.studioAddress),
  studioArea: a.studioAddress
    ? { city: a.studioAddress.city ?? null, locality: a.studioAddress.locality ?? null }
    : null,
  travelFeePaise: a.travelFeePaise,
  services: (a.services ?? []).map(serializeArtistService),
});
