# syntax=docker/dockerfile:1
# Build context: ./server (standalone install; the image does not need the whole workspace).
FROM node:22-alpine AS deps
WORKDIR /app
RUN corepack enable
COPY package.json ./
# Standalone install using the server's own manifest (no workspace lockfile inside the context).
RUN pnpm install --prod --config.node-linker=hoisted --ignore-workspace
COPY prisma ./prisma
COPY prisma.config.js ./
RUN pnpm add prisma@7.10.1 --config.node-linker=hoisted --ignore-workspace && npx prisma generate

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=deps --chown=app:app /app/node_modules ./node_modules
COPY --chown=app:app package.json prisma.config.js ./
COPY --chown=app:app prisma ./prisma
COPY --chown=app:app src ./src
COPY --chown=app:app openapi.yaml ./
USER app
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:4000/health || exit 1
# Run migrations, then start. In multi-replica deploys run `prisma migrate deploy` as a release step instead.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
