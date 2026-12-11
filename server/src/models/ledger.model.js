import { db } from './db.js';

export const ledgerModel = {
  createMany: (rows, c = db) => c.ledgerEntry.createMany({ data: rows }),
  listByTxn: (txnId, c = db) => c.ledgerEntry.findMany({ where: { txnId } }),
  list: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.ledgerEntry.findMany({ where, skip, take, orderBy: { id: 'desc' } }),
      c.ledgerEntry.count({ where }),
    ]),
  /** Net balance (debits - credits) per account (+ref). */
  balances: (where = {}, c = db) =>
    c.ledgerEntry.groupBy({
      by: ['account', 'accountRefId', 'direction'],
      where,
      _sum: { amountPaise: true },
    }),
  existsForPayment: (txnType, paymentId, c = db) =>
    c.ledgerEntry.count({ where: { txnType, paymentId } }),
};
