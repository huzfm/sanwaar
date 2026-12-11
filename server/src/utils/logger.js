import pino from 'pino';
import { env, isProd } from '#src/config/env.js';
import { getContext } from './requestContext.js';

/** Paths never written to logs. Covers tokens, OTPs, phones, passwords and KYC/bank data. */
const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.otp',
  '*.code',
  '*.token',
  '*.refreshToken',
  '*.accessToken',
  '*.phone',
  '*.email',
  '*.totpSecret',
  '*.pan',
  '*.gstin',
  '*.aadhaar',
  '*.accountNumber',
  '*.ifsc',
  '*.upiId',
  '*.kyc',
];

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
  base: { service: 'sanwaar-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  // Every log line carries the request id when one is in scope.
  mixin() {
    const ctx = getContext();
    return ctx?.requestId ? { requestId: ctx.requestId } : {};
  },
  ...(isProd || env.NODE_ENV === 'test'
    ? {}
    : { transport: { target: 'pino-pretty', options: { translateTime: 'SYS:HH:MM:ss' } } }),
});
