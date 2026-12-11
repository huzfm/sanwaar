import { serializeVendorProduct } from './vendor.serializer.js';

/** Admin views. Staff may see vendor identity, but never secrets (hashes, encrypted KYC blobs). */
export const serializeVendorAdmin = (v) => ({
  id: v.id,
  vendorCode: v.vendorCode,
  businessName: v.businessName,
  contactName: v.contactName,
  phone: v.phone,
  email: v.email,
  address: v.address,
  city: v.city ? { id: v.city.id, name: v.city.name } : null,
  status: v.status,
  statusReason: v.statusReason,
  commissionBps: v.commissionBps,
  razorpayLinkedAccountId: v.razorpayLinkedAccountId,
  kycStatus: v.kyc?.status ?? 'NOT_SUBMITTED',
  productCount: v._count?.products,
  emailVerified: v.user ? Boolean(v.user.emailVerifiedAt) : undefined,
  approvedAt: v.approvedAt,
  createdAt: v.createdAt,
});

export const serializeProductAdmin = (p) => ({
  ...serializeVendorProduct(p),
  vendor: p.vendor
    ? {
        id: p.vendor.id,
        vendorCode: p.vendor.vendorCode,
        businessName: p.vendor.businessName,
        status: p.vendor.status,
      }
    : null,
  city: p.city ? { id: p.city.id, name: p.city.name } : null,
  hsnCode: p.hsnCode,
  reviewChecklist: p.reviewChecklist,
});

const person = (u) =>
  u
    ? {
        id: u.id,
        name: [u.firstName, u.lastName].filter(Boolean).join(' ') || null,
        phone: u.phone ?? null,
        email: u.email ?? null,
        codBlocked: u.codBlocked,
      }
    : null;

export const serializeOrderAdminRow = (o) => ({
  id: o.id,
  orderNumber: o.orderNumber,
  status: o.status,
  paymentMethod: o.paymentMethod,
  paymentStatus: o.paymentStatus,
  totalPaise: o.totalPaise,
  paidPaise: o.paidPaise,
  customer: person(o.customer),
  items: o.items?.map((i) => ({
    id: i.id,
    title: i.titleSnapshot,
    status: i.status,
    mode: i.mode,
  })),
  placedAt: o.placedAt,
  createdAt: o.createdAt,
});

export const serializeOrderAdmin = (o) => ({
  ...o,
  customer: person(o.customer),
  idempotencyKey: undefined,
  items: o.items.map((i) => ({
    ...i,
    vendor: i.vendor,
    // OrderItemEvent ids are BigInt, which JSON cannot serialize.
    statusHistory: i.statusHistory?.map((e) => ({ ...e, id: String(e.id) })),
    deposit: i.deposit
      ? { ...i.deposit, refundUpiEnc: undefined, hasRefundUpi: Boolean(i.deposit.refundUpiEnc) }
      : null,
  })),
  deliveryTasks: o.deliveryTasks.map((t) => ({
    ...t,
    otpHash: undefined,
    hasOtp: Boolean(t.otpHash),
  })),
  deposits: undefined,
});

export const serializeDepositAdmin = (d) => ({ ...d, refundUpiEnc: undefined });
