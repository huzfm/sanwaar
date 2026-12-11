# Sanwaar

A marketplace to buy or rent bridal wear and book makeup artists and hairstylists.

| App       | Stack                                                 | Dev URL               |
| --------- | ----------------------------------------------------- | --------------------- |
| `web/`    | Next.js 16 (App Router, JS), Tailwind v4, shadcn/ui   | http://localhost:3000 |
| `admin/`  | Same; staff, vendor (`/vendor`) and delivery views    | http://localhost:3001 |
| `server/` | Express 5 (ESM), Prisma 7 + PostgreSQL, Redis, BullMQ | http://localhost:4000 |

## Quick start

```sh
pnpm install                                   # whole workspace (also runs prisma generate)
brew services start postgresql@17 redis        # or: docker compose up -d postgres redis minio
cp server/.env.example server/.env             # set ENCRYPTION_KEYS
pnpm --filter server db:migrate && pnpm --filter server db:seed   # demo accounts: see server/README.md
pnpm dev                                       # server + web + admin in parallel
```

See `server/README.md` for API details and the database setup.

## Workspace scripts

`pnpm dev`, `pnpm lint`, `pnpm test`, `pnpm format`, `pnpm format:check`. A Husky pre-commit hook runs Prettier on staged files.

## Design system

Both frontends import the light palette, Tailwind theme mappings, focus treatment and shared input sizing from [design/theme.css](design/theme.css). Storefront and console layout rules live in their respective app stylesheets. Use the semantic tokens and existing status variants for new components.

## What's where

- Customer site: `web/` (see `web/README.md`)
- Staff, vendor (`/vendor`), artist (`/artist`) and delivery (`/delivery`) app: `admin/` (see `admin/README.md`)
- API, data model, security model, seed accounts and deployment: `server/README.md`; interactive API docs at `http://localhost:4000/docs`

## Deployment outline

- API + worker: Docker (`server/Dockerfile`) on a VPS behind Traefik/EasyPanel; `docker compose --profile api up -d --build` runs Postgres, Redis, the API and a worker locally the same way.
- `web/` and `admin/` on Vercel (or as Node containers), on separate subdomains; `COOKIE_DOMAIN` on the API must cover them.
- CI (`.github/workflows/ci.yml`): install, `pnpm audit`, format check, lint, migrations, tests, and production builds of both apps. Dependabot keeps dependencies current.
