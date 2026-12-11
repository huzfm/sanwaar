import { randomUUID } from 'node:crypto';
import { requestContext } from '#src/utils/requestContext.js';

const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;

/** Accept a well-formed upstream X-Request-Id (from Traefik etc.) or generate one. */
export function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  const id = incoming && VALID_ID.test(incoming) ? incoming : randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  requestContext.run({ requestId: id }, next);
}
