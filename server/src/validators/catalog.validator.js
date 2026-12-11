import { z } from 'zod';
import { idParam, paise, pageQuery, pincode, ymd, name } from './common.js';
import { paginationQuery } from '#src/utils/pagination.js';

const condition = z.enum(['NEW', 'LIKE_NEW', 'USED']);
const mode = z.enum(['BUY', 'RENT', 'BOTH']);
const jsonish = z.record(z.string(), z.unknown());

const productBase = {
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(20).max(4000),
  categoryId: z.uuid(),
  occasions: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  color: z.string().trim().min(1).max(40),
  fabric: z.string().trim().max(60).optional(),
  work: z.string().trim().max(120).optional(),
  gender: z.enum(['WOMEN', 'MEN', 'UNISEX']).optional(),
  sizeChart: jsonish.optional(),
  measurements: jsonish.optional(),
  condition,
  mode,
  salePricePaise: paise.positive().optional(),
  rentPricePaise: paise.positive().optional(),
  rentPeriodDays: z.number().int().min(1).max(30).optional(),
  rentalDurations: z.array(z.number().int().min(1).max(30)).max(6).optional(),
  securityDepositPaise: paise.optional(),
  cleaningBufferDays: z.number().int().min(0).max(14).optional(),
  alterationRules: z.string().trim().max(1000).optional(),
};

export const catalogSchemas = {
  search: {
    query: z.object({
      ...paginationQuery,
      q: z.string().trim().max(80).optional(),
      city: z.string().max(60).optional(),
      category: z.string().max(60).optional(),
      occasion: z.string().max(40).optional(),
      color: z.string().max(40).optional(),
      size: z.string().max(20).optional(),
      condition: condition.optional(),
      mode: z.enum(['BUY', 'RENT']).optional(),
      minPrice: z.coerce.number().int().min(0).optional(),
      maxPrice: z.coerce.number().int().min(0).optional(),
      sort: z.enum(['newest', 'price_asc', 'price_desc', 'rating']).default('newest'),
    }),
  },
  slug: { params: z.object({ slug: z.string().min(1).max(120) }) },
  availability: {
    params: z.object({ slug: z.string().min(1).max(120) }),
    query: z.object({
      size: z.string().min(1).max(20),
      days: z.coerce.number().int().min(1).max(30).optional(),
      from: ymd.optional(),
      to: ymd.optional(),
    }),
  },
  pincode: { params: z.object({ pincode }) },
  reviewsPage: { params: z.object({ slug: z.string().min(1).max(120) }), query: pageQuery },

  createProduct: { body: z.object(productBase) },
  updateProduct: { params: idParam, body: z.object(productBase).partial() },
  productImages: {
    params: idParam,
    body: z.object({ uploadIds: z.array(z.uuid()).min(1).max(10) }),
  },
  imageParam: { params: z.object({ id: z.uuid(), imageId: z.uuid() }) },
  reorderImages: {
    params: idParam,
    body: z.object({ imageIds: z.array(z.uuid()).min(1).max(10) }),
  },
  addInventory: {
    params: idParam,
    body: z.object({
      size: z.string().trim().min(1).max(20),
      label: z.string().trim().max(60).optional(),
      quantity: z.number().int().min(1).max(20).default(1),
    }),
  },
  updateInventory: {
    params: z.object({ id: z.uuid(), itemId: z.uuid() }),
    body: z.object({
      label: z.string().trim().max(60).optional(),
      status: z.enum(['AVAILABLE', 'RETIRED']).optional(),
    }),
  },
  blockDates: {
    params: z.object({ id: z.uuid(), itemId: z.uuid() }),
    body: z.object({ from: ymd, to: ymd, note: z.string().max(200).optional() }),
  },
  unblock: { params: z.object({ id: z.uuid(), itemId: z.uuid(), blockId: z.uuid() }) },
  vendorList: {
    query: z.object({
      ...paginationQuery,
      status: z
        .enum(['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'ARCHIVED', 'SUSPENDED'])
        .optional(),
    }),
  },

  vendorProfile: {
    body: z.object({
      contactName: name.optional(),
      address: z
        .object({
          line1: z.string().max(200),
          line2: z.string().max(200).optional(),
          city: z.string().max(80),
          state: z.string().max(80),
          pincode,
        })
        .optional(),
    }),
  },
  kyc: {
    body: z.object({
      pan: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Invalid PAN'),
      gstin: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Invalid GSTIN')
        .optional(),
      bankAccountName: z.string().trim().min(2).max(120),
      bankAccountNumber: z
        .string()
        .trim()
        .regex(/^\d{9,18}$/, 'Invalid account number'),
      bankIfsc: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC'),
      upiId: z
        .string()
        .trim()
        .regex(/^[\w.-]{2,256}@[a-zA-Z]{2,64}$/, 'Invalid UPI id')
        .optional(),
      documentUploadIds: z.array(z.uuid()).max(6).optional(),
    }),
  },
  upload: {
    body: z.object({
      purpose: z.enum([
        'PRODUCT_IMAGE',
        'KYC_DOCUMENT',
        'DELIVERY_PROOF',
        'QC_PHOTO',
        'ARTIST_PORTFOLIO',
      ]),
      contentType: z.string().max(100),
      sizeBytes: z.number().int().positive(),
    }),
  },
};
