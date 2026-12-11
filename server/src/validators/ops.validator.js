import { z } from 'zod';
import { idParam, otpCode, paise, pageQuery } from './common.js';
import { paginationQuery } from '#src/utils/pagination.js';

const checklist = z.record(z.string().max(40), z.boolean()).optional();

export const opsSchemas = {
  taskList: { query: z.object({ scope: z.enum(['active', 'done']).default('active') }) },
  taskId: { params: idParam },
  completeTask: {
    params: idParam,
    body: z.object({
      otp: z
        .string()
        .regex(/^\d{4,6}$/)
        .optional(),
      codCollectedPaise: paise.optional(),
      proofUploadIds: z.array(z.uuid()).max(5).default([]),
      notes: z.string().trim().max(500).optional(),
    }),
  },
  failTask: {
    params: idParam,
    body: z.object({
      reason: z.string().trim().min(3).max(300),
      customerRefused: z.boolean().optional(),
    }),
  },
  codDeposit: {
    body: z.object({
      collectionIds: z.array(z.uuid()).min(1).max(200),
      reference: z.string().trim().max(100).optional(),
      notes: z.string().trim().max(500).optional(),
    }),
  },

  adminTasks: {
    query: z.object({
      ...paginationQuery,
      status: z
        .enum(['UNASSIGNED', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELLED'])
        .optional(),
      type: z
        .enum(['PICKUP_FROM_VENDOR', 'DELIVER_TO_CUSTOMER', 'RETURN_PICKUP', 'RETURN_TO_VENDOR'])
        .optional(),
      assigneeId: z.uuid().optional(),
    }),
  },
  assign: {
    params: idParam,
    body: z.object({ assigneeId: z.uuid(), scheduledFor: z.iso.datetime().optional() }),
  },
  qcOutbound: {
    params: z.object({ itemId: z.uuid() }),
    body: z.object({
      result: z.enum(['PASS', 'FAIL']),
      notes: z.string().trim().max(1000).optional(),
      checklist,
      photoUploadIds: z.array(z.uuid()).max(8).default([]),
    }),
  },
  qcReturn: {
    params: z.object({ itemId: z.uuid() }),
    body: z.object({
      result: z.enum(['PASS', 'FAIL']),
      notes: z.string().trim().max(1000).optional(),
      checklist,
      damageFeePaise: paise.default(0),
      dispute: z.boolean().default(false),
      photoUploadIds: z.array(z.uuid()).max(8).default([]),
    }),
  },
  resolveDispute: {
    params: z.object({ itemId: z.uuid() }),
    body: z.object({
      resolution: z.enum(['REOPEN_QC', 'COMPLETE', 'REFUND']),
      note: z.string().trim().min(3).max(1000),
    }),
  },
  decideReturn: {
    params: z.object({ itemId: z.uuid() }),
    body: z.object({
      approve: z.boolean(),
      note: z.string().trim().max(500).optional(),
      pickupDate: z.iso.datetime().optional(),
    }),
  },
  itemParam: { params: z.object({ itemId: z.uuid() }) },
  reconcile: {
    params: idParam,
    body: z.object({ receivedPaise: paise, notes: z.string().trim().max(500).optional() }),
  },
  resolveCod: {
    params: idParam,
    body: z.object({
      recoveredPaise: paise.optional(),
      writeOff: z.boolean().default(false),
      notes: z.string().trim().min(3).max(500),
    }),
  },
  manualRefund: {
    params: idParam,
    body: z.object({ reference: z.string().trim().min(3).max(100) }),
  },
  depositOverride: {
    params: idParam,
    body: z.object({
      lateFeePaise: paise,
      damageFeePaise: paise,
      reason: z.string().trim().min(5).max(500),
    }),
  },
  payoutStatus: {
    params: idParam,
    body: z.object({
      status: z.enum(['PROCESSING', 'PAID', 'FAILED', 'CANCELLED']),
      reference: z.string().trim().max(100).optional(),
      notes: z.string().trim().max(500).optional(),
    }),
  },
  page: { query: pageQuery },
  depositList: {
    query: z.object({
      ...paginationQuery,
      status: z
        .enum(['PENDING', 'HELD', 'REFUND_PENDING', 'REFUNDED', 'PARTIALLY_REFUNDED', 'FORFEITED'])
        .optional(),
    }),
  },
  codList: {
    query: z.object({
      ...paginationQuery,
      status: z.enum(['SUBMITTED', 'RECONCILED', 'DISCREPANCY']).optional(),
    }),
  },
  payoutList: {
    query: z.object({
      ...paginationQuery,
      status: z.enum(['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED']).optional(),
      payeeType: z.enum(['VENDOR', 'ARTIST']).optional(),
    }),
  },
  otp: otpCode,
};
