import { randomUUID } from 'node:crypto';
import { ledgerModel } from '#src/models/ledger.model.js';
import { assertPaise } from '#src/utils/money.js';

/**
 * Double-entry ledger. Every money movement is one transaction (txnId) whose debits equal its
 * credits. Rows are immutable (DB trigger). Zero-amount lines are dropped.
 * @typedef {{ account: string, ref?: string|null, dr?: number, cr?: number, memo?: string, orderItemId?: string }} Line
 */
export const ledgerService = {
  /**
   * @param {any} tx Prisma transaction client (ledger writes always join the business transaction)
   * @param {{ txnType: string, lines: Line[], orderId?: string, artistBookingId?: string, paymentId?: string, payoutId?: string, memo?: string, createdById?: string }} input
   */
  async post(
    tx,
    { txnType, lines, orderId, artistBookingId, paymentId, payoutId, memo, createdById },
  ) {
    const rows = [];
    let debits = 0;
    let credits = 0;
    const txnId = randomUUID();
    for (const l of lines) {
      for (const [direction, amount] of [
        ['DEBIT', l.dr],
        ['CREDIT', l.cr],
      ]) {
        if (!amount) continue;
        assertPaise(amount);
        if (amount < 0) throw new Error(`Negative ledger amount on ${l.account}`);
        if (direction === 'DEBIT') debits += amount;
        else credits += amount;
        rows.push({
          txnId,
          txnType,
          account: l.account,
          accountRefId: l.ref ?? null,
          direction,
          amountPaise: amount,
          orderId: orderId ?? null,
          orderItemId: l.orderItemId ?? null,
          artistBookingId: artistBookingId ?? null,
          paymentId: paymentId ?? null,
          payoutId: payoutId ?? null,
          memo: l.memo ?? memo ?? null,
          createdById: createdById ?? null,
        });
      }
    }
    if (debits !== credits)
      throw new Error(`Unbalanced ledger txn ${txnType}: debits ${debits} != credits ${credits}`);
    if (rows.length) await ledgerModel.createMany(rows, tx);
    return txnId;
  },

  list: (args) => ledgerModel.list(args),

  /** Balances per account/ref as debit-minus-credit. */
  async balances(where) {
    const rows = await ledgerModel.balances(where);
    const map = new Map();
    for (const r of rows) {
      const key = `${r.account}|${r.accountRefId ?? ''}`;
      const cur = map.get(key) ?? { account: r.account, ref: r.accountRefId, balancePaise: 0 };
      cur.balancePaise += (r.direction === 'DEBIT' ? 1 : -1) * (r._sum.amountPaise ?? 0);
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => a.account.localeCompare(b.account));
  },
};
