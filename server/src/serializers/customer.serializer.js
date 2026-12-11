import { CUSTOMER_STATUS_LABEL } from '#src/config/orderFlow.js';

/** Customer's own data (orders, cart, bookings, addresses). Vendor fields are never included. */
export const serializeAddress = (a) => ({
  id: a.id,
  label: a.label ?? null,
  name: a.name,
  phone: a.phone,
  line1: a.line1,
  line2: a.line2 ?? null,
  landmark: a.landmark ?? null,
  city: a.city,
  state: a.state,
  pincode: a.pincode,
  isDefault: a.isDefault,
});

const depositView = (d) =>
  d
    ? {
        amountPaise: d.amountPaise,
        status: d.status,
        collectionMethod: d.collectionMethod,
        deductedPaise: d.deductedPaise,
        lateFeePaise: d.lateFeePaise,
        damageFeePaise: d.damageFeePaise,
        deductionReason: d.deductionReason ?? null,
        refundedPaise: d.refundedPaise,
      }
    : null;

export const serializeOrderItemCustomer = (i) => ({
  id: i.id,
  productSlug: i.product?.slug ?? null,
  title: i.titleSnapshot,
  size: i.size,
  imageUrl: i.imageUrl ?? null,
  mode: i.mode,
  status: i.status,
  statusLabel: CUSTOMER_STATUS_LABEL[i.status] ?? i.status,
  unitPricePaise: i.unitPricePaise,
  taxPaise: i.taxPaise,
  depositPaise: i.depositPaise,
  rentStart: i.rentStart,
  rentEnd: i.rentEnd,
  rentDays: i.rentDays,
  lateFeePaise: i.lateFeePaise,
  damageFeePaise: i.damageFeePaise,
  deliveredAt: i.deliveredAt,
  returnWindowEndsAt: i.returnWindowEndsAt,
  deposit: depositView(i.deposit),
});

export const serializeOrderCustomer = (o) => ({
  id: o.id,
  orderNumber: o.orderNumber,
  status: o.status,
  paymentMethod: o.paymentMethod,
  paymentStatus: o.paymentStatus,
  itemsSubtotalPaise: o.itemsSubtotalPaise,
  depositPaise: o.depositPaise,
  deliveryFeePaise: o.deliveryFeePaise,
  taxPaise: o.taxPaise,
  totalPaise: o.totalPaise,
  onlinePayablePaise: o.onlinePayablePaise,
  codPayablePaise: o.codPayablePaise,
  paidPaise: o.paidPaise,
  refundedPaise: o.refundedPaise,
  shippingAddress: o.shippingAddress,
  holdExpiresAt: o.status === 'PENDING_PAYMENT' ? o.holdExpiresAt : null,
  placedAt: o.placedAt,
  cancelledAt: o.cancelledAt,
  createdAt: o.createdAt,
  items: (o.items ?? []).map(serializeOrderItemCustomer),
});

export const serializeCartItem = (ci, pricing) => ({
  id: ci.id,
  mode: ci.mode,
  size: ci.inventoryItem.size,
  rentStart: ci.rentStart,
  rentDays: ci.rentDays,
  product: {
    id: ci.product.id,
    slug: ci.product.slug,
    title: ci.product.title,
    imageUrl: ci.product.images?.[0]?.url ?? null,
    city: ci.product.city
      ? { id: ci.product.city.id, name: ci.product.city.name, slug: ci.product.city.slug }
      : null,
  },
  pricePaise: pricing?.unitPricePaise ?? null,
  depositPaise: pricing?.depositPaise ?? 0,
  available: pricing?.available ?? false,
  issue: pricing?.issue ?? null,
});

export const serializePaymentIntent = (p) =>
  p
    ? {
        provider: p.provider,
        keyId: p.keyId ?? null,
        providerOrderId: p.providerOrderId,
        amountPaise: p.amountPaise,
        currency: 'INR',
      }
    : null;

export const serializeBookingCustomer = (b) => ({
  id: b.id,
  bookingNumber: b.bookingNumber,
  status: b.status,
  paymentStatus: b.paymentStatus,
  startsAt: b.startsAt,
  endsAt: b.endsAt,
  locationType: b.locationType,
  address: b.address ?? null,
  servicePricePaise: b.servicePricePaise,
  travelFeePaise: b.travelFeePaise,
  taxPaise: b.taxPaise,
  totalPaise: b.totalPaise,
  refundedPaise: b.refundedPaise,
  linkedOrderId: b.linkedOrderId ?? null,
  notes: b.notes ?? null,
  holdExpiresAt: b.status === 'PENDING' && b.paymentStatus === 'UNPAID' ? b.holdExpiresAt : null,
  cancelledAt: b.cancelledAt,
  createdAt: b.createdAt,
  artist: b.artist
    ? {
        id: b.artist.id,
        slug: b.artist.slug,
        displayName: b.artist.displayName,
        type: b.artist.type,
        city: b.artist.city?.name ?? null,
      }
    : null,
  service: b.service
    ? { id: b.service.id, name: b.service.name, durationMinutes: b.service.durationMinutes }
    : null,
});

export const serializeNotification = (n) => ({
  id: n.id,
  template: n.template,
  title: n.title,
  body: n.body,
  readAt: n.readAt,
  createdAt: n.createdAt,
});

export const serializeTicket = (t) => ({
  id: t.id,
  subject: t.subject,
  message: t.message,
  status: t.status,
  resolution: t.resolution ?? null,
  orderId: t.orderId ?? null,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});
