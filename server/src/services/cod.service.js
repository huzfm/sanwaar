import { ACCOUNT, TXN } from '#src/config/ledger.js';
import { codModel } from '#src/models/delivery.model.js';
import { userModel } from '#src/models/user.model.js';
import { transaction } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { ledgerService } from './ledger.service.js';
import { auditService, AUDIT } from './audit.service.js';

/**
 * COD cash ledger: executive collects (CASH_WITH_EXECUTIVE) -> deposits to Sanwaar (declared)
 * -> manager reconciles the amount actually received (BANK). Vendor payouts for COD orders are
 * only possible once every collection on the order is RECONCILED.
 */
export const codService = {
  async wallet(execId) {
    const [inHand, deposited] = await Promise.all([
      codModel.collectionsForExecutive(execId, ['COLLECTED']),
      codModel.collectionsForExecutive(execId, ['DEPOSITED', 'DISCREPANCY']),
    ]);
    return {
      inHandPaise: inHand.reduce((s, c) => s + c.amountPaise, 0),
      awaitingReconciliationPaise: deposited.reduce((s, c) => s + c.amountPaise, 0),
      collections: inHand.map((c) => ({
        id: c.id,
        orderNumber: c.order.orderNumber,
        amountPaise: c.amountPaise,
        collectedAt: c.collectedAt,
      })),
    };
  },

  async submitDeposit(execId, { collectionIds, reference, notes }, ctx) {
    const inHand = await codModel.collectionsForExecutive(execId, ['COLLECTED']);
    const chosen = inHand.filter((c) => collectionIds.includes(c.id));
    if (chosen.length !== new Set(collectionIds).size)
      throw ApiError.badRequest('Some collections are not in your wallet');
    const declared = chosen.reduce((s, c) => s + c.amountPaise, 0);
    const deposit = await transaction(async (tx) => {
      const d = await codModel.createDeposit(
        {
          executiveId: execId,
          declaredPaise: declared,
          reference: reference ?? null,
          notes: notes ?? null,
        },
        tx,
      );
      const res = await codModel.attachToDeposit(
        chosen.map((c) => c.id),
        execId,
        d.id,
        tx,
      );
      if (res.count !== chosen.length) throw ApiError.conflict('Wallet changed, please retry');
      return d;
    });
    await auditService.record({
      ...ctx,
      action: 'cod.deposit_submitted',
      entityType: 'cod_deposit',
      entityId: deposit.id,
      metadata: { declared },
    });
    return deposit;
  },

  listDeposits: (args) => codModel.listDeposits(args),

  async getDeposit(id) {
    const d = await codModel.findDeposit(id);
    if (!d) throw ApiError.notFound('Deposit not found');
    return d;
  },

  async reconcile(id, { receivedPaise, notes }, ctx) {
    const d = await this.getDeposit(id);
    if (d.status !== 'SUBMITTED') throw ApiError.conflict('Already reconciled');
    const match = receivedPaise === d.declaredPaise;
    await transaction(async (tx) => {
      const res = await codModel.transitionDeposit(
        id,
        ['SUBMITTED'],
        {
          status: match ? 'RECONCILED' : 'DISCREPANCY',
          receivedPaise,
          notes: notes ?? d.notes,
          reconciledById: ctx.actorId,
          reconciledAt: new Date(),
        },
        tx,
      );
      if (res.count === 0) throw ApiError.conflict('Already reconciled');
      await codModel.setStatusForDeposit(id, match ? 'RECONCILED' : 'DISCREPANCY', tx);
      if (receivedPaise > 0) {
        await ledgerService.post(tx, {
          txnType: TXN.COD_DEPOSIT_RECONCILED,
          createdById: ctx.actorId,
          memo: `COD deposit ${id}`,
          lines: [
            { account: ACCOUNT.BANK, dr: receivedPaise },
            { account: ACCOUNT.CASH_WITH_EXECUTIVE, ref: d.executiveId, cr: receivedPaise },
          ],
        });
      }
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.COD_RECONCILED,
      entityType: 'cod_deposit',
      entityId: id,
      metadata: { declared: d.declaredPaise, received: receivedPaise, match },
    });
    return this.getDeposit(id);
  },

  /** Resolve a discrepancy once the shortfall is recovered (or written off with a reason). */
  async resolveDiscrepancy(id, { recoveredPaise, writeOff, notes }, ctx) {
    const d = await this.getDeposit(id);
    if (d.status !== 'DISCREPANCY') throw ApiError.conflict('No discrepancy to resolve');
    const shortfall = d.declaredPaise - (d.receivedPaise ?? 0);
    if (!writeOff && recoveredPaise !== shortfall)
      throw ApiError.badRequest('Recovered amount must equal the shortfall, or write it off');
    await transaction(async (tx) => {
      await codModel.transitionDeposit(
        id,
        ['DISCREPANCY'],
        {
          status: 'RECONCILED',
          receivedPaise: (d.receivedPaise ?? 0) + (recoveredPaise ?? 0),
          notes,
        },
        tx,
      );
      await codModel.setStatusForDeposit(id, 'RECONCILED', tx);
      if (recoveredPaise) {
        await ledgerService.post(tx, {
          txnType: TXN.COD_DEPOSIT_RECONCILED,
          createdById: ctx.actorId,
          memo: `Shortfall recovered ${id}`,
          lines: [
            { account: ACCOUNT.BANK, dr: recoveredPaise },
            { account: ACCOUNT.CASH_WITH_EXECUTIVE, ref: d.executiveId, cr: recoveredPaise },
          ],
        });
      }
      const loss = shortfall - (recoveredPaise ?? 0);
      if (writeOff && loss > 0) {
        await ledgerService.post(tx, {
          txnType: TXN.COD_SHORTFALL,
          createdById: ctx.actorId,
          memo: `Write-off ${id}: ${notes}`,
          lines: [
            { account: ACCOUNT.PENALTY_REVENUE, dr: loss },
            { account: ACCOUNT.CASH_WITH_EXECUTIVE, ref: d.executiveId, cr: loss },
          ],
        });
      }
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.COD_RECONCILED,
      entityType: 'cod_deposit',
      entityId: id,
      metadata: { resolved: true, recoveredPaise, writeOff, notes },
    });
    return this.getDeposit(id);
  },

  async outstanding() {
    const rows = await codModel.outstandingByExecutive();
    const byExec = new Map();
    for (const r of rows) {
      const cur = byExec.get(r.executiveId) ?? {
        executiveId: r.executiveId,
        inHandPaise: 0,
        depositedPaise: 0,
      };
      if (r.status === 'COLLECTED') cur.inHandPaise += r._sum.amountPaise ?? 0;
      else cur.depositedPaise += r._sum.amountPaise ?? 0;
      byExec.set(r.executiveId, cur);
    }
    const out = [];
    for (const v of byExec.values()) {
      const u = await userModel.findById(v.executiveId);
      out.push({ ...v, name: [u?.firstName, u?.lastName].filter(Boolean).join(' ') });
    }
    return out;
  },
};
