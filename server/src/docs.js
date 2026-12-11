import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import swaggerUi from 'swagger-ui-express';
import { env } from '#src/config/env.js';

const SPEC_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../openapi.yaml');

/** Serves the hand-written OpenAPI spec at /docs (when DOCS_ENABLED) and /openapi.json. */
export function mountDocs(app) {
  if (!env.DOCS_ENABLED || !fs.existsSync(SPEC_PATH)) return;
  const spec = YAML.parse(fs.readFileSync(SPEC_PATH, 'utf8'));
  app.get('/openapi.json', (_req, res) => res.json(spec));
  // Swagger UI needs inline scripts/styles; relax CSP for this path only.
  app.use(
    '/docs',
    (_req, res, next) => {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
      );
      next();
    },
    swaggerUi.serve,
    swaggerUi.setup(spec, { customSiteTitle: 'Sanwaar API' }),
  );
}
