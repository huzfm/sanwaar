/** Vendor-facing DTOs: own catalog and orders with MINIMAL customer info (first name + city). */
export const serializeVendorProfile = (v) => ({
  id: v.id,
  vendorCode: v.vendorCode,
  businessName: v.businessName,
  contactName: v.contactName,
  phone: v.phone,
  email: v.email,
  address: v.address,
  city: v.city ? { id: v.city.id, name: v.city.name } : null,
  status: v.status,
  statusReason: v.statusReason ?? null,
  kycStatus: v.kyc?.status ?? 'NOT_SUBMITTED',
  kycNotes: v.kyc?.reviewNotes ?? null,
  payoutAccountLinked: Boolean(v.razorpayLinkedAccountId),
  createdAt: v.createdAt,
});

const img = (i) => ({
  id: i.id,
  url: i.url,
  width: i.width,
  height: i.height,
  sortOrder: i.sortOrder,
});

export const serializeVendorProduct = (p) => ({
  id: p.id,
  slug: p.slug,
  title: p.title,
  description: p.description,
  category: p.category ? { id: p.category.id, name: p.category.name } : null,
  occasions: p.occasions,
  color: p.color,
  fabric: p.fabric,
  work: p.work,
  gender: p.gender,
  sizeChart: p.sizeChart,
  measurements: p.measurements,
  condition: p.condition,
  mode: p.mode,
  salePricePaise: p.salePricePaise,
  rentPricePaise: p.rentPricePaise,
  rentPeriodDays: p.rentPeriodDays,
  rentalDurations: p.rentalDurations,
  securityDepositPaise: p.securityDepositPaise,
  cleaningBufferDays: p.cleaningBufferDays,
  alterationRules: p.alterationRules,
  status: p.status,
  rejectionReason: p.rejectionReason ?? null,
  images: (p.images ?? []).map(img),
  inventory: (p.inventory ?? []).map((i) => ({
    id: i.id,
    sku: i.sku,
    size: i.size,
    label: i.label,
    status: i.status,
    // Dates only: which periods the unit is booked or blocked (never who booked it).
    blocks: i.blocks?.map((b) => ({
      id: b.id,
      kind: b.kind,
      status: b.status,
      from: b.blockedFrom,
      to: b.blockedTo,
      note: b.kind === 'MAINTENANCE' ? b.note : null,
    })),
  })),
  inventoryCount: p._count?.inventory ?? p.inventory?.length ?? 0,
  rating: { average: p.ratingAvg, count: p.ratingCount },
  submittedAt: p.submittedAt,
  approvedAt: p.approvedAt,
  updatedAt: p.updatedAt,
});

/** Customer identity minimised: first name and city only. No phone, no street address. */
export const serializeVendorOrderItem = (i) => ({
  id: i.id,
  orderNumber: i.order?.orderNumber,
  title: i.titleSnapshot,
  size: i.size,
  mode: i.mode,
  status: i.status,
  rentStart: i.rentStart,
  rentEnd: i.rentEnd,
  unitPricePaise: i.unitPricePaise,
  commissionPaise: i.commissionPaise,
  vendorPayablePaise: i.vendorPayablePaise,
  vendorAdjustmentPaise: i.vendorAdjustmentPaise,
  customer: {
    firstName: i.order?.customer?.firstName ?? 'Customer',
    city: i.order?.shippingAddress?.city ?? null,
  },
  paidOut: Boolean(i.payoutId || i.razorpayTransferId),
  createdAt: i.createdAt,
});

export const serializePayout = (p) => ({
  id: p.id,
  payeeType: p.payeeType,
  method: p.method,
  status: p.status,
  amountPaise: p.amountPaise,
  periodStart: p.periodStart,
  periodEnd: p.periodEnd,
  reference: p.reference,
  notes: p.notes,
  paidAt: p.paidAt,
  createdAt: p.createdAt,
  lines:
    p.orderItems?.map((i) => ({
      id: i.id,
      title: i.titleSnapshot,
      orderNumber: i.order?.orderNumber,
      amountPaise: i.vendorPayablePaise,
    })) ??
    p.artistBookings?.map((b) => ({
      id: b.id,
      bookingNumber: b.bookingNumber,
      amountPaise: b.artistPayablePaise,
    })),
});
