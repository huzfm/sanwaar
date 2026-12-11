# Sanwaar interface audit

Sanwaar is a marketplace for buying or renting bridal wear and booking makeup and hair artists. The storefront (`web/`) is for couples. The operations app (`admin/`) serves staff (approvals, fulfilment, QC, COD, deposits), vendors (`/vendor`), artists (`/artist`) and delivery executives (`/delivery`). Both are Next 16 App Router apps using Tailwind v4, Radix primitives and TanStack Query. Authentication, permissions, pricing, orders, bookings and payments are handled by the API.

## Design direction

| Surface    | Direction                                                                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storefront | Editorial bridal boutique: Playfair headings, DM Sans body, ivory paper, terracotta actions, deep-brown navigation, crisp 0–6px corners (`[--radius:0.25rem]` on `<html>`). |
| Operations | Compact, task-first console on the same palette with a 0.5rem radius, dense tables, left-rule stat tiles and a dark brown sidebar.                                          |
| Both       | One interactive colour (brand terracotta) for buttons and links. Status is shown by tinted badges with a text label, never by colour alone.                                 |

References used in an earlier pass: Aashni + Co (category-led garment discovery), WedMeGood (artist specialty, location and price shown beside identity) and Shopify order management (payment separated from fulfilment, plus order search and status filters). No live competitor research was done in this pass.

Styling rule (user request): Tailwind classes only. Both `globals.css` files only import Tailwind, tw-animate and `design/theme.css`. Shared class strings live in `web/lib/utils.js`.

## Findings fixed in this pass

| Area                  | Problem                                                                                                                | Fix                                                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shop                  | React duplicate-key error: both price inputs had `key=""`.                                                             | Prefixed keys (`min-`/`max-`).                                                                                                                      |
| Shop                  | Active filters were only visible in the sidebar, which is hidden on mobile.                                            | Removable filter chips above the results, plus "Clear all".                                                                                         |
| Home                  | Three section headings used two different styles.                                                                      | All use the same heading and `textLink` pattern. Artist rows match the editorial list style.                                                        |
| Storefront            | 12–16px rounded cards clashed with square product imagery. Blue "info" badges were off-palette.                        | Radii tightened to `rounded-lg`, storefront radius set to 0.25rem, `info` badge made neutral.                                                       |
| Product page          | "Rent this look" was disabled with no explanation.                                                                     | Inline hint linked via `aria-describedby` ("Choose a size…" / "Choose the date…").                                                                  |
| Artist booking        | The button stayed disabled when no address was chosen.                                                                 | Button label reads "Choose an address". Cancellation copy clarified.                                                                                |
| Order detail          | "Need help?" looked like plain text.                                                                                   | "Get help with this order →" link.                                                                                                                  |
| Account               | "Email: —" and a generic "Save".                                                                                       | "Not added" and "Save profile" / "Saving…".                                                                                                         |
| Admin shell           | Full-screen "Opening your workspace…" text, then a layout jump. The error screen used ad-hoc buttons.                  | Shell-shaped skeleton (`ShellSkeleton`) also used as the Suspense fallback. The error screen uses `Button`.                                         |
| Admin                 | Next dev "instant navigation" error on every route: pages wait for the client-side staff session by design.            | `experimental.instantInsights.validationLevel: 'manual-warning'` in `admin/next.config.mjs`.                                                        |
| Admin                 | Links were royal blue while actions were terracotta.                                                                   | All links use `text-brand`. `info` badge made neutral.                                                                                              |
| Admin tables (mobile) | Columns shrank until IDs broke mid-word ("ren t", "SW26/1114/0001").                                                   | `min-w-[42rem]` inside the existing scroll container. `td` uses `overflow-wrap: break-word` instead of `anywhere`.                                  |
| Admin stats (mobile)  | 11 full-width tiles, one per row.                                                                                      | Two columns from 0px, with smaller type and padding on phones.                                                                                      |
| Delivery tasks        | Royal-blue text "Refresh", a dashed one-off empty box, the error shown as bare text, and tab roles without tab panels. | Ghost button with spinner, shared `EmptyState` with an explanation, retry on error, and a segmented control using `aria-pressed` with 44px targets. |

## Functional bugs found during review

| Bug                                                                                           | Cause                                                                                        | Status                                                                                                                                               |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin order detail: "Couldn't load this order" (500 `Do not know how to serialize a BigInt`). | `OrderItemEvent.id` is a BigInt, included through `items[].statusHistory`.                   | Fixed in `server/src/serializers/admin.serializer.js` (ids stringified). Checked by serializing a real order. **Takes effect after an API restart.** |
| Vendor overview: "Couldn't load your overview" (500 from `/vendor/statement`).                | The generated Prisma client (13:06) predated the `order_item_adjustments` migration (13:10). | Ran `pnpm --filter server db:generate`. `vendorStatement` now returns. **Takes effect after an API restart.**                                        |

## Inventory and verification

Legend: ✅ done and seen in headless Chrome · 🔍 reviewed in source only · — not applicable.
Widths checked: 1440 desktop; 390 and 320 mobile (scroll-width overflow and console errors).

### Storefront (`web/`)

| Route                                             | Reviewed | Improved | Responsive  | States                                 | Visual |
| ------------------------------------------------- | -------- | -------- | ----------- | -------------------------------------- | ------ |
| `/`                                               | ✅       | ✅       | ✅ 320–1440 | empty "New pieces…" (source)           | ✅     |
| `/shop`                                           | ✅       | ✅       | ✅          | skeleton, error with retry, no results | ✅     |
| `/p/[slug]`                                       | ✅       | ✅       | ✅          | disabled reason                        | ✅     |
| `/artists`, `/artists/[slug]`                     | ✅       | ✅       | ✅          | slot error / empty (source)            | ✅     |
| `/login`                                          | ✅       | —        | ✅          | OTP steps not exercised                | ✅     |
| `/account`                                        | ✅       | ✅       | ✅          | —                                      | ✅     |
| `/orders`, `/orders/[id]`, `/orders/[id]/invoice` | ✅       | ✅       | ✅          | —                                      | ✅     |
| `/bookings`, `/wishlist`, `/cart`, `/checkout`    | ✅       | radius   | ✅          | empty states seen (no data)            | ✅     |
| `/support`, `/policies`, 404                      | ✅       | —        | ✅          | —                                      | ✅     |
| `/reset-password`, `/verify-email`                | 🔍       | radius   | —           | —                                      | —      |

### Operations (`admin/`)

| Area                                                                                                                                                                                                                          | Reviewed   | Improved               | Responsive (390) | Visual                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------- | ---------------- | --------------------------------------------------------------------- |
| Shell, skeleton, error                                                                                                                                                                                                        | ✅         | ✅                     | ✅               | ✅                                                                    |
| `/dashboard`, `/reports`                                                                                                                                                                                                      | ✅         | ✅                     | ✅               | ✅                                                                    |
| `/orders`, `/orders/[id]`                                                                                                                                                                                                     | ✅         | tables, links, API fix | ✅               | list ✅; detail needs an API restart                                  |
| `/products`, `/vendors`, `/categories`, `/tasks`, `/cod`, `/deposits`, `/artists`, `/bookings`, `/customers`, `/support`, `/reviews`, `/risk`, `/payouts`, `/staff`, `/cities`, `/settings`, `/audit`, `/privacy`, `/account` | ✅ (sweep) | tables, links          | ✅ no overflow   | sweep only                                                            |
| `/vendor`, `/vendor/products`, `/vendor/products/new`, `/vendor/orders`, `/vendor/payouts`, `/vendor/profile`                                                                                                                 | ✅         | grid, API fix          | ✅               | ✅                                                                    |
| `/delivery`, `/delivery/wallet`                                                                                                                                                                                               | ✅         | ✅                     | ✅               | ✅                                                                    |
| `/delivery/[id]`, `/artist/*`                                                                                                                                                                                                 | 🔍         | links                  | —                | not opened (no task data; the seed artist must change password first) |
| `/login`, `/signup`, `/reset-password`, `/verify-email`                                                                                                                                                                       | login ✅   | —                      | ✅               | login ✅                                                              |

## How it was tested

- The Claude-in-Chrome extension was not connected. Pages were rendered with a local headless Chrome (DevTools protocol) script.
- Signed-in pages used short-lived access cookies minted by the server's own `tokenService` for local seed users (customer, admin, vendor, delivery). No database writes were made.
- `pnpm lint` (web, admin, server) passed. `pnpm build` passed for web (23 pages) and admin (49 pages).
- No automated tests exist, by request.

## Remaining limitations and recommendations

- The running API was not restarted, because another process owns it. Until it is, the two server fixes above are not live.
- Artist-role pages, delivery task detail, checkout with items, and the OTP / staff TOTP login steps were reviewed in source only.
- Seed product images are generated placeholders. The storefront needs real photography to look its best.
- Dark mode: not a requirement and not introduced. Both apps declare `color-scheme: light`.
- Admin tables scroll horizontally on phones. A card layout for the busiest tables (orders, tasks) would be a future improvement.
