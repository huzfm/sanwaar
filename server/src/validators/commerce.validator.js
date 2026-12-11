import { z } from 'zod';
import { idParam, name, pageQuery, phone, pincode, ymd } from './common.js';

const address = {
  label: z.string().trim().max(30).optional(),
  name,
  phone,
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode,
  isDefault: z.boolean().optional(),
};

export const commerceSchemas = {
  createAddress: { body: z.object(address) },
  updateAddress: { params: idParam, body: z.object(address).partial() },
  idParam: { params: idParam },
  page: { query: pageQuery },
  addToCart: {
    body: z
      .object({
        productId: z.uuid(),
        size: z.string().trim().min(1).max(20),
        mode: z.enum(['BUY', 'RENT']),
        rentStart: ymd.optional(),
        rentDays: z.number().int().min(1).max(30).optional(),
      })
      .refine((v) => v.mode === 'BUY' || (v.rentStart && v.rentDays), {
        message: 'Pick rental dates',
        path: ['rentStart'],
      }),
  },
  checkout: {
    body: z.object({
      addressId: z.uuid(),
      paymentMethod: z.enum(['ONLINE', 'COD']),
      cartItemIds: z.array(z.uuid()).max(20).optional(),
      notes: z.string().trim().max(500).optional(),
    }),
  },
  cancelOrder: {
    params: idParam,
    body: z.object({ reason: z.string().trim().max(300).optional() }),
  },
  itemParam: { params: z.object({ id: z.uuid(), itemId: z.uuid() }) },
  returnRequest: {
    params: z.object({ id: z.uuid(), itemId: z.uuid() }),
    body: z.object({ reason: z.string().trim().min(5).max(500) }),
  },
  refundUpi: {
    params: z.object({ id: z.uuid(), itemId: z.uuid() }),
    body: z.object({
      upiId: z
        .string()
        .trim()
        .regex(/^[\w.-]{2,256}@[a-zA-Z]{2,64}$/, 'Invalid UPI id'),
    }),
  },
  verifyPayment: {
    body: z.object({
      providerOrderId: z.string().min(3).max(100),
      providerPaymentId: z.string().min(3).max(100),
      signature: z.string().min(1).max(256),
    }),
  },
  mockPayment: {
    body: z.object({ providerOrderId: z.string().min(3).max(100), fail: z.boolean().optional() }),
  },
  booking: {
    body: z
      .object({
        artistId: z.uuid(),
        serviceId: z.uuid(),
        startsAt: z.iso.datetime(),
        locationType: z.enum(['CUSTOMER_ADDRESS', 'STUDIO']),
        addressId: z.uuid().optional(),
        linkedOrderId: z.uuid().optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .refine((v) => v.locationType === 'STUDIO' || v.addressId, {
        message: 'Choose an address',
        path: ['addressId'],
      }),
  },
  slots: {
    params: z.object({ slug: z.string().min(1).max(120) }),
    query: z.object({ serviceId: z.uuid(), date: ymd }),
  },
  artistList: {
    query: pageQuery.extend({
      city: z.string().max(60).optional(),
      type: z.enum(['MAKEUP', 'HAIR']).optional(),
      q: z.string().max(60).optional(),
      sort: z.enum(['popular', 'rating']).default('popular'),
    }),
  },
  review: {
    body: z
      .object({
        orderItemId: z.uuid().optional(),
        bookingId: z.uuid().optional(),
        rating: z.number().int().min(1).max(5),
        title: z.string().trim().max(100).optional(),
        body: z.string().trim().max(2000).optional(),
      })
      .refine((v) => Boolean(v.orderItemId) !== Boolean(v.bookingId), {
        message: 'Review either an item or a booking',
        path: ['orderItemId'],
      }),
  },
  productParam: { params: z.object({ productId: z.uuid() }) },
  markRead: { body: z.object({ ids: z.array(z.uuid()).max(100).optional() }) },
  support: {
    body: z.object({
      subject: z.string().trim().min(3).max(120),
      message: z.string().trim().min(10).max(3000),
      orderId: z.uuid().optional(),
      name: z.string().trim().max(80).optional(),
      contact: z.string().trim().max(120).optional(),
    }),
  },
};
