import { z } from 'zod';
import { normalizeIndianPhone } from '#src/utils/phone.js';
import { paginationQuery } from '#src/utils/pagination.js';

export const uuid = z.uuid();
export const idParam = z.object({ id: z.uuid() });
export const phone = z
  .string()
  .max(20)
  .transform((v, ctx) => {
    const n = normalizeIndianPhone(v);
    if (!n)
      ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit Indian mobile number' });
    return n ?? '';
  });
export const email = z
  .email()
  .max(254)
  .transform((v) => v.trim().toLowerCase());
export const password = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Include a letter')
  .regex(/\d/, 'Include a number');
export const otpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');
export const totpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');
export const paise = z.number().int().min(0).max(100_000_000_00);
export const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
export const pincode = z.string().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit pincode');
export const name = z.string().trim().min(1).max(80);
export const text = (max = 2000) => z.string().trim().max(max);
export const pageQuery = z.object(paginationQuery);
export const token = z.string().min(20).max(512);
export const challengeToken = z.string().min(20).max(2048);
