export const API_PREFIX = '/api/v1';

/** Audience values; access tokens for one app must never be accepted by the other. */
export const AUDIENCE = Object.freeze({ WEB: 'sanwaar-web', ADMIN: 'sanwaar-admin' });

export const PAGINATION = Object.freeze({ DEFAULT_LIMIT: 20, MAX_LIMIT: 100 });

export const ERROR_CODES = Object.freeze({
  BAD_REQUEST: 'BAD_REQUEST',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
});

/** Cookie names are distinct per app so a web session can never authenticate admin routes. */
export const COOKIES = Object.freeze({
  WEB: { access: 'sw_at', refresh: 'sw_rt', session: 'sw_session', refreshPath: '/api/v1/auth' },
  ADMIN: {
    access: 'swa_at',
    refresh: 'swa_rt',
    session: 'swa_session',
    refreshPath: '/api/v1/staff-auth',
  },
  CSRF: 'sw_csrf',
});

export const OTP = Object.freeze({
  LENGTH: 6,
  TTL_SEC: 300,
  MAX_ATTEMPTS: 5,
  RESEND_COOLDOWN_SEC: 60,
  MAX_PER_TARGET_PER_HOUR: 5,
  MAX_PER_IP_PER_HOUR: 20,
});

export const LOCKOUT = Object.freeze({ MAX_FAILURES: 5, LOCK_MINUTES: 15 });

export const UPLOAD_LIMITS = Object.freeze({
  PRODUCT_IMAGE: {
    maxBytes: 10 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/avif'],
    public: true,
  },
  ARTIST_PORTFOLIO: {
    maxBytes: 10 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    public: true,
  },
  KYC_DOCUMENT: {
    maxBytes: 8 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    public: false,
  },
  DELIVERY_PROOF: {
    maxBytes: 8 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    public: false,
  },
  QC_PHOTO: {
    maxBytes: 8 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    public: false,
  },
});
