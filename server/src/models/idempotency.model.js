import { db } from './db.js';

export const idempotencyModel = {
  find: (userId, scope, key, c = db) =>
    c.idempotencyKey.findUnique({ where: { userId_scope_key: { userId, scope, key } } }),
  create: (data, c = db) => c.idempotencyKey.create({ data }),
  complete: (id, statusCode, responseBody, c = db) =>
    c.idempotencyKey.update({ where: { id }, data: { statusCode, responseBody } }),
  remove: (id, c = db) => c.idempotencyKey.delete({ where: { id } }),
  purgeOlderThan: (before, c = db) =>
    c.idempotencyKey.deleteMany({ where: { createdAt: { lt: before } } }),
};
