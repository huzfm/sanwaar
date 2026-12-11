import { reportModel } from '#src/models/report.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { toCsv } from '#src/utils/csv.js';
import { addDays } from '#src/utils/dates.js';
import { ledgerService } from './ledger.service.js';
import { codService } from './cod.service.js';
import { auditService, AUDIT } from './audit.service.js';

const countMap = (rows) => Object.fromEntries(rows.map((r) => [r.status, r._count]));

export const reportService = {
  async dashboard() {
    const since30 = addDays(new Date(), -30);
    const [orders, items, products, vendors, gmv30, bookings30, pending, daily, top, cod] =
      await Promise.all([
        reportModel.orderStatusCounts(),
        reportModel.itemStatusCounts(),
        reportModel.productStatusCounts(),
        reportModel.vendorStatusCounts(),
        reportModel.gmvSince(since30),
        reportModel.bookingsSince(since30),
        reportModel.pendingCounts(),
        reportModel.dailyOrders(since30),
        reportModel.topProducts(since30),
        codService.outstanding(),
      ]);
    const [
      productReviews,
      vendorApprovals,
      unassignedTasks,
      codDeposits,
      depositRefunds,
      riskFlags,
      openTickets,
      disputes,
    ] = pending;
    return {
      last30Days: {
        orders: gmv30._count,
        gmvPaise: gmv30._sum.itemsSubtotalPaise ?? 0,
        bookings: bookings30._count,
        bookingValuePaise: bookings30._sum.totalPaise ?? 0,
      },
      queues: {
        productReviews,
        vendorApprovals,
        unassignedTasks,
        codDeposits,
        depositRefunds,
        riskFlags,
        openTickets,
        disputes,
      },
      orderStatus: countMap(orders),
      itemStatus: countMap(items),
      productStatus: countMap(products),
      vendorStatus: countMap(vendors),
      daily: daily.map((d) => ({ day: d.day, orders: d.orders, gmvPaise: Number(d.gmv) })),
      topProducts: top.map((t) => ({
        id: t.id,
        title: t.title,
        orders: t.orders,
        revenuePaise: Number(t.revenue),
      })),
      codOutstanding: cod,
    };
  },

  ledgerBalances: () => ledgerService.balances({}),

  /** CSV export; every export is audited (DPDP + finance controls). */
  async exportOrders({ from, to }, ctx) {
    const fromD = new Date(from);
    const toD = new Date(to);
    if (!(fromD < toD)) throw ApiError.badRequest('Invalid date range');
    if (toD.getTime() - fromD.getTime() > 370 * 86_400_000)
      throw ApiError.badRequest('Range too large (max 1 year)');
    const rows = await reportModel.ordersForExport(fromD, toD);
    await auditService.record({
      ...ctx,
      action: AUDIT.DATA_EXPORT,
      entityType: 'report',
      entityId: 'orders',
      metadata: { from, to, rows: rows.length },
    });
    const headers = [
      'orderNumber',
      'placedAt',
      'status',
      'paymentMethod',
      'paymentStatus',
      'itemsSubtotalPaise',
      'depositPaise',
      'deliveryFeePaise',
      'taxPaise',
      'totalPaise',
      'paidPaise',
      'refundedPaise',
      'pincode',
    ];
    return toCsv(headers, rows);
  },
};
