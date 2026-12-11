# Sanwaar admin (staff, vendor, artist and delivery app)

Next.js 16 (App Router, JavaScript), the same design tokens in a calmer palette, TanStack Query and Table, Recharts, react-hook-form/zod-style validation from the API, sonner. Never indexed (`noindex` meta + `X-Robots-Tag`), never linked from the customer site, and served on its own origin.

```sh
cp .env.example .env.local
pnpm dev -p 3001    # http://localhost:3001
```

## Areas by role

| Role               | Home         | What they can do                                                                                                                                    |
| ------------------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| SUPER_ADMIN, ADMIN | `/dashboard` | everything below plus vendors & KYC, artists, staff, deposits, payouts, cities, categories, settings, audit, data requests                          |
| MANAGER            | `/dashboard` | product approvals, orders/QC/returns/disputes, delivery assignment, COD reconciliation, bookings, customers, support, reviews, risk, delivery staff |
| VENDOR             | `/vendor`    | products (photos, units, blocked dates, submit for review), orders (customer first name + city only), payouts, profile & KYC                        |
| ARTIST             | `/artist`    | bookings (contact details once confirmed), weekly hours and time off, portfolio, payouts                                                            |
| DELIVERY_EXECUTIVE | `/delivery`  | mobile task list: start, delivery OTP, cash collection, proof photos, fail/refused, cash wallet hand-in                                             |

Sign-in (`/login`) follows the API's steps: password → forced change on first login → TOTP enrolment (QR rendered locally) → TOTP verification. Vendors, artists and executives may also use mobile OTP. Vendors apply at `/signup`.

The sidebar hides links a role can't use, but this is cosmetic: every API route enforces RBAC (deny by default) and ownership. `proxy.js` only checks the `swa_session` hint cookie to redirect signed-out visitors.

Uploads (product photos, KYC documents, QC and delivery proof) go straight to storage via short-lived signed URLs (`lib/upload.js`); the API then verifies magic bytes and re-encodes images. Set `UPLOAD_HOSTS` to the storage host(s) in production so the CSP allows them.

## Deploy

Separate origin/subdomain from the customer site (e.g. `admin.sanwaar.in`). Set `NEXT_PUBLIC_API_URL`, `IMAGE_HOSTS`, `UPLOAD_HOSTS`.
