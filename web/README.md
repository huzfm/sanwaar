# Sanwaar web (customer site)

Next.js 16 (App Router, JavaScript, Cache Components), Tailwind v4 tokens, shadcn/ui (Radix), TanStack Query, sonner.

```sh
cp .env.example .env.local
pnpm dev            # http://localhost:3000 (the API must run on :4000)
pnpm build && pnpm start
```

## Pages

`/` home · `/shop` browse/search with filters · `/p/[slug]` product (gallery with zoom, size guide, rent/buy toggle, availability calendar) · `/cart` · `/checkout` (address, online or COD, idempotent order creation) · `/orders`, `/orders/[id]` (tracking, pay, cancel, returns, deposit UPI, reviews), `/orders/[id]/invoice` · `/artists`, `/artists/[slug]` (slot booking) · `/bookings` · `/account` (profile, addresses, devices, data export/deletion) · `/wishlist` · `/support` · `/policies` · `/login` (mobile OTP or email) · `/verify-email`, `/reset-password` · `sitemap.xml`, `robots.txt`.

## How it fits together

- **Public pages** read the catalog on the server through `lib/server-api.js` (`'use cache'` + `cacheLife`), so they prerender and stay fast. Nothing user-specific is cached on the server.
- **Signed-in pages** are client components that call the API with `credentials: 'include'` (`lib/api.js`): httpOnly cookies, double-submit CSRF header, one silent refresh on 401. Tokens are never readable from JS.
- `proxy.js` redirects signed-out visitors away from account pages using the non-secret `sw_session` hint cookie. It is UX only; the API enforces authentication and ownership on every request.
- Payments: `lib/pay.js` opens Razorpay Checkout for a server-created order and verifies the signature on the server; with the dev mock gateway it completes immediately.
- Copy never mentions vendors; product data comes from vendor-anonymous API serializers.
- Security headers and CSP live in `lib/security-headers.mjs` (Razorpay origins allowed only for scripts/frames it needs).

## Deploy

Vercel or any Node host. Set `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` and `IMAGE_HOSTS` (CDN host for product images). The API's `COOKIE_DOMAIN` must cover both the site and the API subdomains.
