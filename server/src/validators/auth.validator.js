import { z } from 'zod';
import {
  challengeToken,
  email,
  name,
  otpCode,
  password,
  phone,
  token,
  totpCode,
  pincode,
} from './common.js';

const acceptTerms = z.literal(true, { error: 'Please accept the terms and privacy policy' });

export const authSchemas = {
  otpRequest: { body: z.object({ phone }) },
  otpVerify: { body: z.object({ phone, code: otpCode }) },
  signup: {
    body: z.object({
      signupToken: z.string().min(20).max(2048),
      firstName: name,
      lastName: name.optional(),
      email: email.optional(),
      acceptTerms,
    }),
  },
  emailRegister: {
    body: z.object({ email, password, firstName: name, lastName: name.optional(), acceptTerms }),
  },
  emailLogin: { body: z.object({ email, password: z.string().min(1).max(128) }) },
  verifyEmail: { body: z.object({ token }) },
  forgot: { body: z.object({ email }) },
  reset: { body: z.object({ token, password }) },
  updateMe: { body: z.object({ firstName: name.optional(), lastName: name.optional() }) },
  changePassword: {
    body: z.object({ currentPassword: z.string().max(128).optional(), newPassword: password }),
  },
  sessionParam: { params: z.object({ familyId: z.uuid() }) },
  deleteAccount: { body: z.object({ reason: z.string().max(500).optional() }) },

  staffLogin: { body: z.object({ email, password: z.string().min(1).max(128) }) },
  initialPassword: { body: z.object({ challengeToken, newPassword: password }) },
  totpSetup: { body: z.object({ challengeToken }) },
  totpCode: { body: z.object({ challengeToken, code: totpCode }) },
  vendorSignup: {
    body: z.object({
      email,
      password,
      phone,
      contactName: name,
      businessName: z.string().trim().min(2).max(120),
      cityId: z.uuid(),
      address: z.object({
        line1: z.string().trim().min(3).max(200),
        line2: z.string().trim().max(200).optional(),
        city: z.string().trim().max(80),
        state: z.string().trim().max(80),
        pincode,
      }),
      acceptTerms,
    }),
  },
};
