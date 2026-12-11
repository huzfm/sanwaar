import { z } from 'zod';

/**
 * Environment schema. The process refuses to start if anything is missing or invalid.
 * Secrets come only from the environment (or a secret manager that populates it).
 */
const csv = z.string().transform((s) =>
  s
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean),
);
const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');
const secret = z.string().min(32, 'must be at least 32 characters');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    HOST: z.string().default('0.0.0.0'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    API_PUBLIC_URL: z.url().default('http://localhost:4000'),

    DATABASE_URL: z.url().startsWith('postgres'),
    REDIS_URL: z.url().startsWith('redis'),

    WEB_ORIGIN: z.url(),
    ADMIN_ORIGIN: z.url(),
    EXTRA_CORS_ORIGINS: csv.default([]),

    JSON_BODY_LIMIT: z.string().default('100kb'),
    GLOBAL_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(300),

    // Auth
    JWT_WEB_SECRET: secret,
    JWT_ADMIN_SECRET: secret,
    ACCESS_TOKEN_TTL_SEC: z.coerce.number().int().min(60).max(3600).default(900),
    WEB_REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    ADMIN_REFRESH_TTL_HOURS: z.coerce.number().int().min(1).max(72).default(12),
    COOKIE_DOMAIN: z.string().optional(),
    COOKIE_SECURE: bool.optional(),
    /** HMAC pepper for OTP codes, phone lookups and other non-password hashes. */
    HASH_PEPPER: secret,

    // Field-level encryption keys: "v1:<base64 32 bytes>,v2:<base64 32 bytes>"; the last one is current.
    ENCRYPTION_KEYS: z
      .string()
      .min(1)
      .transform((s, ctx) =>
        s.split(',').map((pair) => {
          const [version, b64] = pair.split(':');
          const key = Buffer.from(b64 ?? '', 'base64');
          if (!version || key.length !== 32) {
            ctx.addIssue({
              code: 'custom',
              message: 'each key must be "<version>:<base64 of 32 bytes>"',
            });
          }
          return { version, key };
        }),
      ),

    // Storage
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    LOCAL_STORAGE_DIR: z.string().default('./storage'),
    S3_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().default('auto'),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_PUBLIC_BUCKET: z.string().optional(),
    S3_PRIVATE_BUCKET: z.string().optional(),
    S3_FORCE_PATH_STYLE: bool.default(false),
    PUBLIC_ASSET_BASE_URL: z.string().optional(),

    // Payments
    PAYMENTS_PROVIDER: z.enum(['mock', 'razorpay']).default('mock'),
    RAZORPAY_KEY_ID: z.string().optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

    // Notifications
    SMS_PROVIDER: z.enum(['console', 'msg91', 'twilio']).default('console'),
    MSG91_AUTH_KEY: z.string().optional(),
    MSG91_SENDER_ID: z.string().optional(),
    TWILIO_ACCOUNT_SID: z.string().optional(),
    TWILIO_AUTH_TOKEN: z.string().optional(),
    TWILIO_FROM: z.string().optional(),
    TWILIO_WHATSAPP_FROM: z.string().optional(),
    EMAIL_PROVIDER: z.enum(['console', 'smtp']).default('console'),
    SMTP_URL: z.string().optional(),
    EMAIL_FROM: z.string().default('Sanwaar <no-reply@sanwaar.local>'),

    RUN_WORKERS: bool.default(true),
    DOCS_ENABLED: bool.optional(),
    SENTRY_DSN: z.string().optional(),
  })
  .superRefine((e, ctx) => {
    const need = (cond, keys, why) => {
      if (!cond) return;
      for (const k of keys)
        if (!e[k]) ctx.addIssue({ code: 'custom', path: [k], message: `required ${why}` });
    };
    need(
      e.STORAGE_DRIVER === 's3',
      [
        'S3_ACCESS_KEY_ID',
        'S3_SECRET_ACCESS_KEY',
        'S3_PUBLIC_BUCKET',
        'S3_PRIVATE_BUCKET',
        'PUBLIC_ASSET_BASE_URL',
      ],
      'when STORAGE_DRIVER=s3',
    );
    need(
      e.PAYMENTS_PROVIDER === 'razorpay',
      ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'],
      'when PAYMENTS_PROVIDER=razorpay',
    );
    need(
      e.SMS_PROVIDER === 'msg91',
      ['MSG91_AUTH_KEY', 'MSG91_SENDER_ID'],
      'when SMS_PROVIDER=msg91',
    );
    need(
      e.SMS_PROVIDER === 'twilio',
      ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'],
      'when SMS_PROVIDER=twilio',
    );
    need(e.EMAIL_PROVIDER === 'smtp', ['SMTP_URL'], 'when EMAIL_PROVIDER=smtp');
    if (e.NODE_ENV === 'production') {
      const forbid = (cond, path, message) =>
        cond && ctx.addIssue({ code: 'custom', path: [path], message });
      forbid(
        e.PAYMENTS_PROVIDER === 'mock',
        'PAYMENTS_PROVIDER',
        'mock payments are not allowed in production',
      );
      forbid(
        e.SMS_PROVIDER === 'console',
        'SMS_PROVIDER',
        'console SMS is not allowed in production',
      );
      forbid(
        e.EMAIL_PROVIDER === 'console',
        'EMAIL_PROVIDER',
        'console email is not allowed in production',
      );
      forbid(
        e.STORAGE_DRIVER === 'local',
        'STORAGE_DRIVER',
        'local storage is not allowed in production',
      );
      forbid(
        e.JWT_WEB_SECRET === e.JWT_ADMIN_SECRET,
        'JWT_ADMIN_SECRET',
        'must differ from JWT_WEB_SECRET',
      );
    }
  });

function loadEnv() {
  // Blank values (`KEY=`) count as unset so optional/default fields behave as documented.
  const raw = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ''));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    // Logger depends on env, so print directly. Never echo values, only the failing keys.
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    console.error(`Invalid environment configuration:\n${issues.join('\n')}`);
    process.exit(1);
  }
  const data = parsed.data;
  return Object.freeze({
    ...data,
    COOKIE_SECURE: data.COOKIE_SECURE ?? data.NODE_ENV === 'production',
    DOCS_ENABLED: data.DOCS_ENABLED ?? data.NODE_ENV !== 'production',
  });
}

export const env = loadEnv();
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
