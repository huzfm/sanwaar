import { z } from 'zod';
import { email, idParam, name, paise, phone, pincode } from './common.js';
import { paginationQuery } from '#src/utils/pagination.js';

const bps = z.number().int().min(0).max(10_000);
const minute = z.number().int().min(0).max(1440);
const addressJson = z.object({
  line1: z.string().max(200),
  line2: z.string().max(200).optional(),
  locality: z.string().max(80).optional(),
  city: z.string().max(80),
  state: z.string().max(80),
  pincode,
});

export const adminSchemas = {
  staffList: {
    query: z.object({
      ...paginationQuery,
      role: z.enum(['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY_EXECUTIVE', 'ARTIST']).optional(),
      status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']).optional(),
      q: z.string().max(80).optional(),
    }),
  },
  staffCreate: {
    body: z.object({
      role: z.enum(['MANAGER', 'ADMIN', 'DELIVERY_EXECUTIVE']),
      email,
      phone: phone.optional(),
      firstName: name,
      lastName: name.optional(),
    }),
  },
  staffUpdate: {
    params: idParam,
    body: z.object({
      firstName: name.optional(),
      lastName: name.optional(),
      phone: phone.optional(),
      role: z.enum(['MANAGER', 'ADMIN', 'DELIVERY_EXECUTIVE']).optional(),
      status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']).optional(),
    }),
  },
  id: { params: idParam },

  vendorList: {
    query: z.object({
      ...paginationQuery,
      status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']).optional(),
      q: z.string().max(80).optional(),
    }),
  },
  vendorStatus: {
    params: idParam,
    body: z.object({
      status: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED']),
      reason: z.string().trim().max(500).optional(),
    }),
  },
  vendorUpdate: {
    params: idParam,
    body: z.object({
      commissionBps: bps.nullable().optional(),
      razorpayLinkedAccountId: z
        .string()
        .regex(/^acc_[A-Za-z0-9]{8,32}$/)
        .nullable()
        .optional(),
    }),
  },
  kycReview: {
    params: idParam,
    body: z.object({
      decision: z.enum(['VERIFY', 'REJECT']),
      notes: z.string().trim().max(500).optional(),
    }),
  },

  productList: {
    query: z.object({
      ...paginationQuery,
      status: z
        .enum(['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'ARCHIVED', 'SUSPENDED'])
        .optional(),
      q: z.string().max(80).optional(),
      vendorId: z.uuid().optional(),
    }),
  },
  productDecision: {
    params: idParam,
    body: z.object({
      decision: z.enum(['APPROVE', 'REJECT', 'REQUEST_CHANGES']),
      reason: z.string().trim().max(1000).optional(),
      checklist: z.record(z.string().max(40), z.boolean()).optional(),
    }),
  },
  productSuspend: {
    params: idParam,
    body: z.object({ reason: z.string().trim().max(500).optional() }),
  },

  categoryCreate: {
    body: z.object({
      name,
      slug: z
        .string()
        .regex(/^[a-z0-9-]{2,60}$/)
        .optional(),
      parentId: z.uuid().optional(),
      hsnCode: z
        .string()
        .regex(/^\d{4,8}$/)
        .optional(),
      sortOrder: z.number().int().optional(),
      active: z.boolean().optional(),
    }),
  },
  categoryUpdate: {
    params: idParam,
    body: z.object({
      name: name.optional(),
      hsnCode: z
        .string()
        .regex(/^\d{4,8}$/)
        .nullable()
        .optional(),
      sortOrder: z.number().int().optional(),
      active: z.boolean().optional(),
    }),
  },

  cityCreate: {
    body: z.object({
      name,
      state: name,
      stateCode: z.string().regex(/^\d{2}$/, 'Two-digit GST state code'),
      slug: z
        .string()
        .regex(/^[a-z0-9-]{2,60}$/)
        .optional(),
      active: z.boolean().optional(),
      hubAddress: addressJson.optional(),
    }),
  },
  cityUpdate: {
    params: idParam,
    body: z.object({
      name: name.optional(),
      state: name.optional(),
      stateCode: z
        .string()
        .regex(/^\d{2}$/)
        .optional(),
      active: z.boolean().optional(),
      hubAddress: addressJson.optional(),
    }),
  },
  areasUpsert: {
    params: idParam,
    body: z.object({
      areas: z
        .array(
          z.object({
            pincode,
            name: z.string().max(80).optional(),
            active: z.boolean().default(true),
            deliveryFeePaise: paise.default(0),
          }),
        )
        .min(1)
        .max(500),
    }),
  },
  areaUpdate: {
    params: idParam,
    body: z.object({
      name: z.string().max(80).optional(),
      active: z.boolean().optional(),
      deliveryFeePaise: paise.optional(),
    }),
  },

  orderList: {
    query: z.object({
      ...paginationQuery,
      status: z
        .enum(['PENDING_PAYMENT', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'DISPUTED'])
        .optional(),
      q: z.string().max(40).optional(),
      itemStatus: z.string().max(30).optional(),
    }),
  },
  adminCancel: { params: idParam, body: z.object({ reason: z.string().trim().min(3).max(300) }) },

  artistList: { query: z.object({ ...paginationQuery, q: z.string().max(80).optional() }) },
  artistCreate: {
    body: z.object({
      email,
      phone: phone.optional(),
      firstName: name,
      lastName: name.optional(),
      displayName: z.string().trim().min(2).max(80),
      type: z.enum(['MAKEUP', 'HAIR', 'BOTH']),
      bio: z.string().trim().max(2000).optional(),
      cityId: z.uuid(),
      travelRadiusKm: z.number().int().min(0).max(200).optional(),
      servicePincodes: z.array(pincode).max(300).optional(),
      studioAddress: addressJson.optional(),
      bufferMinutes: z.number().int().min(0).max(480).optional(),
      travelFeePaise: paise.optional(),
      commissionBps: bps.optional(),
    }),
  },
  artistUpdate: {
    params: idParam,
    body: z.object({
      displayName: z.string().trim().min(2).max(80).optional(),
      type: z.enum(['MAKEUP', 'HAIR', 'BOTH']).optional(),
      bio: z.string().trim().max(2000).optional(),
      travelRadiusKm: z.number().int().min(0).max(200).optional(),
      servicePincodes: z.array(pincode).max(300).optional(),
      studioAddress: addressJson.nullable().optional(),
      bufferMinutes: z.number().int().min(0).max(480).optional(),
      travelFeePaise: paise.optional(),
      commissionBps: bps.nullable().optional(),
      razorpayLinkedAccountId: z
        .string()
        .regex(/^acc_[A-Za-z0-9]{8,32}$/)
        .nullable()
        .optional(),
      active: z.boolean().optional(),
    }),
  },
  serviceCreate: {
    params: idParam,
    body: z.object({
      name: z.string().trim().min(2).max(80),
      description: z.string().trim().max(500).optional(),
      type: z.enum(['MAKEUP', 'HAIR', 'BOTH']),
      durationMinutes: z.number().int().min(15).max(720),
      pricePaise: paise.positive(),
      active: z.boolean().optional(),
    }),
  },
  serviceUpdate: {
    params: z.object({ id: z.uuid(), serviceId: z.uuid() }),
    body: z.object({
      name: z.string().trim().min(2).max(80).optional(),
      description: z.string().trim().max(500).optional(),
      durationMinutes: z.number().int().min(15).max(720).optional(),
      pricePaise: paise.positive().optional(),
      active: z.boolean().optional(),
    }),
  },
  availability: {
    body: z.object({
      availability: z
        .array(
          z.object({
            weekday: z.number().int().min(0).max(6),
            startMinute: minute,
            endMinute: minute,
          }),
        )
        .max(28),
    }),
  },
  availabilityAdmin: {
    params: idParam,
    body: z.object({
      availability: z
        .array(
          z.object({
            weekday: z.number().int().min(0).max(6),
            startMinute: minute,
            endMinute: minute,
          }),
        )
        .max(28),
    }),
  },
  bookingList: {
    query: z.object({
      ...paginationQuery,
      status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
      artistId: z.uuid().optional(),
    }),
  },
  bookingCancel: { params: idParam, body: z.object({ reason: z.string().trim().min(3).max(300) }) },
  bookingFinish: { params: idParam, body: z.object({ outcome: z.enum(['COMPLETED', 'NO_SHOW']) }) },
  artistProfile: {
    body: z.object({
      bio: z.string().trim().max(2000).optional(),
      travelRadiusKm: z.number().int().min(0).max(200).optional(),
      portfolioUploadIds: z.array(z.uuid()).max(10).optional(),
      removePortfolioUrls: z.array(z.url()).max(30).optional(),
    }),
  },
  timeOff: {
    body: z.object({
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      reason: z.string().trim().max(200).optional(),
    }),
  },
  artistBookings: {
    query: z.object({
      ...paginationQuery,
      scope: z.enum(['upcoming', 'past']).default('upcoming'),
    }),
  },

  customerList: { query: z.object({ ...paginationQuery, q: z.string().max(80).optional() }) },
  codBlock: { params: idParam, body: z.object({ blocked: z.boolean() }) },
  riskList: {
    query: z.object({
      ...paginationQuery,
      open: z
        .enum(['true', 'false'])
        .default('true')
        .transform((v) => v === 'true'),
    }),
  },
  reviewList: {
    query: z.object({ ...paginationQuery, status: z.enum(['PUBLISHED', 'HIDDEN']).optional() }),
  },
  moderate: { params: idParam, body: z.object({ status: z.enum(['PUBLISHED', 'HIDDEN']) }) },
  supportList: {
    query: z.object({
      ...paginationQuery,
      status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
    }),
  },
  supportUpdate: {
    params: idParam,
    body: z.object({
      status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
      resolution: z.string().trim().max(2000).optional(),
      assigneeId: z.uuid().optional(),
    }),
  },
  settingKey: {
    params: z.object({ key: z.string().regex(/^[a-z]{2,30}$/) }),
    body: z.object({ value: z.unknown() }),
  },
  auditList: {
    query: z.object({
      ...paginationQuery,
      action: z.string().max(60).optional(),
      entityType: z.string().max(40).optional(),
      entityId: z.string().max(60).optional(),
      actorId: z.uuid().optional(),
    }),
  },
  exportOrders: { query: z.object({ from: z.iso.date(), to: z.iso.date() }) },
  dataRequests: {
    query: z.object({
      ...paginationQuery,
      status: z.enum(['PENDING', 'COMPLETED', 'REJECTED']).optional(),
    }),
  },
  dataDecide: {
    params: idParam,
    body: z.object({ approve: z.boolean(), reason: z.string().trim().max(300).optional() }),
  },
  ledgerList: {
    query: z.object({
      ...paginationQuery,
      account: z.string().max(40).optional(),
      orderId: z.uuid().optional(),
    }),
  },
};
