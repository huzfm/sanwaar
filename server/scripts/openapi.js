/**
 * Generates openapi.yaml from the real Express routers and their Zod validators, so the spec
 * cannot drift from the code. Run: `pnpm --filter server openapi` (no DB/Redis needed).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import YAML from 'yaml';

// Routers import config/env.js; provide inert values so generation works without a .env.
const DUMMY = {
  DATABASE_URL: 'postgresql://x:x@localhost:5432/x',
  REDIS_URL: 'redis://localhost:6379',
  WEB_ORIGIN: 'http://localhost:3000',
  ADMIN_ORIGIN: 'http://localhost:3001',
  JWT_WEB_SECRET: 'x'.repeat(32),
  JWT_ADMIN_SECRET: 'y'.repeat(32),
  HASH_PEPPER: 'z'.repeat(32),
  ENCRYPTION_KEYS: `v1:${Buffer.alloc(32).toString('base64')}`,
};
for (const [k, v] of Object.entries(DUMMY)) process.env[k] ??= v;

const MOUNTS = [
  ['/auth', 'auth', 'Customer auth & account'],
  ['/staff-auth', 'staffAuth', 'Staff, vendor & artist auth'],
  ['/uploads', 'upload', 'Uploads'],
  ['/vendor', 'vendor', 'Vendor panel'],
  ['/artist', 'artist', 'Artist panel'],
  ['/delivery', 'delivery', 'Delivery executive'],
  ['/admin', 'admin', 'Admin & operations'],
  ['', 'public', 'Public catalog'],
  ['', 'customer', 'Customer'],
];

const toJson = (schema, io) => {
  try {
    return z.toJSONSchema(schema, { io, unrepresentable: 'any' });
  } catch {
    return { type: 'object' };
  }
};
const strip = ({ $schema, ...rest }) => rest; // eslint-disable-line no-unused-vars

const paths = {};
for (const [prefix, file, tag] of MOUNTS) {
  const router = (await import(`../src/routes/${file}.routes.js`)).default;
  const layers = router.stack;
  layers.forEach((layer, idx) => {
    if (!layer.route) return;
    const routePath = layer.route.path;
    const metas = layer.route.stack.map((s) => s.handle.openapi).filter(Boolean);
    // Router-level middleware registered before this route (router.use(...)) that matches its path.
    const inherited = layers
      .slice(0, idx)
      .filter((l) => !l.route && l.handle.openapi && l.match(routePath))
      .map((l) => l.handle.openapi);
    const all = [...inherited, ...metas];
    const auth = all.find((m) => m.auth);
    const schemas = Object.assign({}, ...all.filter((m) => m.schemas).map((m) => m.schemas));
    const perms = all.flatMap((m) => m.permissions ?? []);
    const anyPerms = all.flatMap((m) => m.anyPermissions ?? []);
    const oaPath =
      `/api/v1${prefix}${routePath}`.replace(/:(\w+)/g, '{$1}').replace(/\/$/, '') || '/';

    for (const method of Object.keys(layer.route.methods)) {
      const op = {
        tags: [tag],
        operationId: `${method}_${(prefix + routePath).replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
        responses: {
          200: { $ref: '#/components/responses/Ok' },
          default: { $ref: '#/components/responses/Error' },
        },
      };
      const params = [];
      for (const [where, schema] of [
        ['path', schemas.params],
        ['query', schemas.query],
      ]) {
        if (!schema) continue;
        const js = toJson(schema, 'input');
        for (const [name, s] of Object.entries(js.properties ?? {}))
          params.push({
            name,
            in: where,
            required: where === 'path' || (js.required ?? []).includes(name),
            schema: strip(s),
          });
      }
      for (const m of routePath.matchAll(/:(\w+)/g))
        if (!params.some((p) => p.in === 'path' && p.name === m[1]))
          params.push({ name: m[1], in: 'path', required: true, schema: { type: 'string' } });
      if (all.some((m) => m.idempotency))
        params.push({ $ref: '#/components/parameters/IdempotencyKey' });
      if (params.length) op.parameters = params;
      if (schemas.body)
        op.requestBody = {
          required: true,
          content: { 'application/json': { schema: strip(toJson(schemas.body, 'input')) } },
        };
      if (auth)
        op.security = auth.optional
          ? [{}, { [auth.auth === 'ADMIN' ? 'adminSession' : 'webSession']: [] }]
          : [{ [auth.auth === 'ADMIN' ? 'adminSession' : 'webSession']: [] }];
      const notes = [
        perms.length && `Requires permission: ${perms.join(', ')}.`,
        anyPerms.length && `Requires any of: ${anyPerms.join(', ')}.`,
        method !== 'get' && 'Send the CSRF token from GET /csrf as X-CSRF-Token.',
      ].filter(Boolean);
      if (notes.length) op.description = notes.join(' ');
      (paths[oaPath] ??= {})[method] = op;
    }
  });
}

paths['/api/v1/csrf'] = {
  get: {
    tags: ['Public catalog'],
    summary: 'Issue a CSRF token (double-submit cookie)',
    responses: { 200: { $ref: '#/components/responses/Ok' } },
  },
};
paths['/api/v1/payments/webhooks/razorpay'] = {
  post: {
    tags: ['Payments'],
    summary: 'Razorpay webhook (raw body, signature-verified, idempotent)',
    parameters: [
      { name: 'x-razorpay-signature', in: 'header', required: true, schema: { type: 'string' } },
    ],
    responses: { 200: { $ref: '#/components/responses/Ok' } },
  },
};
paths['/health'] = {
  get: { tags: ['Health'], summary: 'Liveness', responses: { 200: { description: 'OK' } } },
};
paths['/ready'] = {
  get: {
    tags: ['Health'],
    summary: 'Readiness (database and Redis)',
    responses: { 200: { description: 'Ready' }, 503: { description: 'Not ready' } },
  },
};

const spec = {
  openapi: '3.1.0',
  info: {
    title: 'Sanwaar API',
    version: '1.0.0',
    description:
      'Bridal buy/rent marketplace and artist booking. All responses use the envelope `{ success, data, error }`. Amounts are integer paise. Auth uses httpOnly cookies; web and admin use separate cookies and JWT audiences. Generated by scripts/openapi.js from the route validators.',
  },
  servers: [{ url: 'http://localhost:4000' }],
  tags: [...new Set(MOUNTS.map((m) => m[2])), 'Payments', 'Health'].map((name) => ({ name })),
  paths: Object.fromEntries(Object.entries(paths).sort(([a], [b]) => a.localeCompare(b))),
  components: {
    securitySchemes: {
      webSession: {
        type: 'apiKey',
        in: 'cookie',
        name: 'sw_at',
        description: 'Customer access token (httpOnly).',
      },
      adminSession: {
        type: 'apiKey',
        in: 'cookie',
        name: 'swa_at',
        description: 'Staff/vendor/artist/executive access token (httpOnly).',
      },
    },
    parameters: {
      IdempotencyKey: {
        name: 'Idempotency-Key',
        in: 'header',
        required: true,
        schema: { type: 'string', minLength: 8, maxLength: 100 },
      },
    },
    schemas: {
      Envelope: {
        type: 'object',
        required: ['success', 'data', 'error'],
        properties: {
          success: { type: 'boolean' },
          data: {},
          meta: {
            type: 'object',
            properties: {
              page: { type: 'integer' },
              limit: { type: 'integer' },
              total: { type: 'integer' },
              totalPages: { type: 'integer' },
            },
          },
          error: { $ref: '#/components/schemas/Error' },
        },
      },
      Error: {
        type: ['object', 'null'],
        properties: {
          code: { type: 'string' },
          message: { type: 'string' },
          details: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                in: { type: 'string' },
                path: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
        },
      },
    },
    responses: {
      Ok: {
        description: 'Success',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Envelope' } } },
      },
      Error: {
        description: 'Error (400 validation, 401, 403, 404, 409 conflict, 422, 429 rate limited)',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Envelope' } } },
      },
    },
  },
};

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../openapi.yaml');
fs.writeFileSync(
  out,
  `# Generated by scripts/openapi.js — do not edit by hand.\n${YAML.stringify(spec, { aliasDuplicateObjects: false })}`,
);
console.error(`Wrote ${Object.keys(paths).length} paths to ${path.relative(process.cwd(), out)}`);
process.exit(0);
