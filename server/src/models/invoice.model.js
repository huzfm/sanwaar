import { db } from './db.js';

export const invoiceModel = {
  create: (data, c = db) => c.invoice.create({ data }),
  findForOrder: (orderId, c = db) =>
    c.invoice.findFirst({ where: { orderId }, orderBy: { issuedAt: 'desc' } }),
};
