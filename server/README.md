# Sanwaar API (server/)

Node.js + Express 5 (ESM, JavaScript), PostgreSQL via Prisma 7, Redis, BullMQ, Zod, Pino.

## Prerequisites

- Node 22+ and pnpm (run `pnpm install` at the repo root)
- PostgreSQL 17 and Redis 7: `brew services start postgresql@17 redis`, or `docker compose up -d postgres redis` from the repo root

One-time database setup with Homebrew Postgres:

```sh
psql -d postgres -c "CREATE ROLE sanwaar LOGIN PASSWORD 'sanwaar' CREATEDB;"
psql -d postgres -c "CREATE DATABASE sanwaar OWNER sanwaar;"
```

## Run

```sh
cp .env.example .env          # set ENCRYPTION_KEYS (command in the file) and secrets
pnpm db:migrate               # migrations (btree_gist/citext, exclusion constraints)
pnpm db:seed                  # idempotent demo data (see below)
pnpm dev                      # http://localhost:4000, workers run in-process (RUN_WORKERS=true)
```

- Health: `GET /health` (liveness), `GET /ready` (DB + Redis). API under `/api/v1`.
- API docs: `http://localhost:4000/docs` (Swagger UI, when `DOCS_ENABLED`; off in production by default) and `/openapi.json`.
- Regenerate the spec after changing routes or validators: `pnpm openapi` (writes `openapi.yaml`).

### Development drivers

| Concern  | Dev default                                                   | Production                                                               |
| -------- | ------------------------------------------------------------- | ------------------------------------------------------------------------ |
| SMS/OTP  | printed to the server log `[dev sms]`                         | configured SMS provider                                                  |
| Email    | logged                                                        | SMTP                                                                     |
| Payments | `PAYMENTS_PROVIDER=mock` (`/payments/mock/complete` captures) | Razorpay Orders + Route, webhook at `/api/v1/payments/webhooks/razorpay` |
| Storage  | `STORAGE_DRIVER=local` (`./storage`, signed local URLs)       | S3/R2: public bucket for product images, private bucket for KYC/proof/QC |

### Seed accounts (development only)

`pnpm db:seed` creates 2 cities with pincodes, 6 categories, 2 approved vendors with 6 approved products, a makeup artist with services and hours, and staff of each role. Password for every seeded staff/vendor/artist account is `Sanwaar@Dev2026!` (override with `SEED_PASSWORD`; required in production).

| Login                                    | Role               | Notes                                         |
| ---------------------------------------- | ------------------ | --------------------------------------------- |
| superadmin@sanwaar.local                 | SUPER_ADMIN        | forced password change + TOTP enrolment       |
| admin@sanwaar.local                      | ADMIN              | forced password change + TOTP enrolment       |
| manager@sanwaar.local                    | MANAGER            | forced password change + TOTP enrolment       |
| delivery@sanwaar.local / 9000000101      | DELIVERY_EXECUTIVE | email+password or mobile OTP; password change |
| vendor.zari@, vendor.shahi@sanwaar.local | VENDOR             | approved; KYC not submitted                   |
| artist.noor@sanwaar.local                | ARTIST             | password change on first login                |
| customer mobile 9000000401               | CUSTOMER           | sign in on the web app with OTP from the log  |

## Layout

| Folder             | Responsibility                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| `src/config`       | env validation (startup fails on bad env), constants, RBAC map, order state machine, settings schemas |
| `src/routes`       | wire middleware (auth → RBAC → validate → rate limit → idempotency) + controllers                     |
| `src/controllers`  | parse request, call service, serialize response                                                       |
| `src/services`     | business logic, transactions, ownership checks, ledger postings, audit                                |
| `src/models`       | Prisma data access per entity                                                                         |
| `src/middlewares`  | requestId, auth, rbac, csrf, validate, rateLimit, idempotency, upload, error                          |
| `src/validators`   | Zod schemas per module (also the source of `openapi.yaml`)                                            |
| `src/serializers`  | whitelisted DTOs: public (vendor-anonymous), customer, vendor, delivery, admin                        |
| `src/jobs`         | BullMQ workers: notifications, hold expiry, payouts, scheduler (returns, retention)                   |
| `src/integrations` | payments (razorpay/mock), sms, email, storage (local/s3), redis, error tracking                       |
| `scripts/`         | `openapi.js` spec generator                                                                           |

## Key guarantees

- **Vendor anonymity:** customer DTOs are strict whitelists, and `assertNoVendorFields` throws in non-production if a vendor field slips into a customer payload.
- **No double booking:** rentals hold a `tstzrange` block per physical unit; a Postgres exclusion constraint rejects overlaps even under concurrency. Artist bookings use the same pattern.
- **Money:** integer paise everywhere, server-computed prices/deposits/fees, idempotent order and booking creation (`Idempotency-Key`), append-only double-entry ledger (`/admin/ledger`).
- **Auth:** OTP (hashed, 5 min, 5 attempts, cooldown, per-phone/IP limits) and argon2id passwords; TOTP mandatory for ADMIN/SUPER_ADMIN/MANAGER; rotating refresh tokens with reuse detection; separate cookies and JWT audiences for web and admin; double-submit CSRF.
- **Data protection:** AES-256-GCM field encryption with key versioning for KYC/bank/UPI; uploads checked by magic bytes and re-encoded (EXIF stripped); private files only via short-lived signed URLs; audit log for sensitive actions; DPDP export/deletion flow and retention job.

## Deploy

- Docker image: `server/Dockerfile` (runs `prisma migrate deploy` then the API). Run a second container with `node src/worker.js` and set `RUN_WORKERS=false` on API replicas (see the `api` profile in the root `docker-compose.yml`).
- Behind Traefik/EasyPanel: set `TRUST_PROXY=1`, `COOKIE_SECURE=true`, `COOKIE_DOMAIN=.your-domain` (so web/admin subdomains can send cookies to the API subdomain), `WEB_ORIGIN`/`ADMIN_ORIGIN` to the exact HTTPS origins, and point Razorpay webhooks at `/api/v1/payments/webhooks/razorpay`.
- Error tracking: `src/integrations/errorTracker.js` is the single hook; add the Sentry SDK there and set `SENTRY_DSN`. Until then errors are logged with request IDs.

## Scripts

`dev`, `start`, `worker`, `lint`, `test` (Vitest; no tests written yet, by request), `openapi`, `db:generate`, `db:migrate`, `db:deploy`, `db:seed`, `db:studio`.
