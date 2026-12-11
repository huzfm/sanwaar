import { db } from './db.js';

/** Read-only aggregates for dashboards and reports. */
export const reportModel = {
  orderStatusCounts: (c = db) => c.order.groupBy({ by: ['status'], _count: true }),
  itemStatusCounts: (c = db) =>
    c.orderItem.groupBy({
      by: ['status'],
      where: { status: { not: 'PENDING_PAYMENT' } },
      _count: true,
    }),
  productStatusCounts: (c = db) => c.product.groupBy({ by: ['status'], _count: true }),
  vendorStatusCounts: (c = db) => c.vendor.groupBy({ by: ['status'], _count: true }),
  gmvSince: (since, c = db) =>
    c.order.aggregate({
      where: { placedAt: { gte: since }, status: { notIn: ['PENDING_PAYMENT', 'CANCELLED'] } },
      _sum: { itemsSubtotalPaise: true, totalPaise: true },
      _count: true,
    }),
  dailyOrders: (since, c = db) => c.$queryRaw`
    SELECT to_char(date_trunc('day', placed_at AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD') AS day,
           count(*)::int AS orders, coalesce(sum(items_subtotal_paise), 0)::bigint AS gmv
    FROM orders WHERE placed_at >= ${since} AND status NOT IN ('PENDING_PAYMENT', 'CANCELLED')
    GROUP BY 1 ORDER BY 1`,
  bookingsSince: (since, c = db) =>
    c.artistBooking.aggregate({
      where: { createdAt: { gte: since }, status: { in: ['CONFIRMED', 'COMPLETED'] } },
      _sum: { totalPaise: true },
      _count: true,
    }),
  pendingCounts: (c = db) =>
    Promise.all([
      c.product.count({ where: { status: 'PENDING_REVIEW' } }),
      c.vendor.count({ where: { status: 'PENDING' } }),
      c.deliveryTask.count({ where: { status: 'UNASSIGNED' } }),
      c.codDeposit.count({ where: { status: 'SUBMITTED' } }),
      c.deposit.count({ where: { status: 'REFUND_PENDING' } }),
      c.riskFlag.count({ where: { resolvedAt: null } }),
      c.supportTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      c.orderItem.count({ where: { status: 'DISPUTED' } }),
    ]),
  topProducts: (since, c = db) => c.$queryRaw`
    SELECT p.id, p.title, count(oi.id)::int AS orders, coalesce(sum(oi.unit_price_paise), 0)::bigint AS revenue
    FROM order_items oi JOIN products p ON p.id = oi.product_id JOIN orders o ON o.id = oi.order_id
    WHERE o.placed_at >= ${since} AND oi.status NOT IN ('PENDING_PAYMENT', 'CANCELLED')
    GROUP BY p.id, p.title ORDER BY revenue DESC LIMIT 10`,
  ordersForExport: (from, to, c = db) =>
    c.order.findMany({
      where: { placedAt: { gte: from, lt: to } },
      orderBy: { placedAt: 'asc' },
      select: {
        orderNumber: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        itemsSubtotalPaise: true,
        depositPaise: true,
        deliveryFeePaise: true,
        taxPaise: true,
        totalPaise: true,
        paidPaise: true,
        refundedPaise: true,
        pincode: true,
        placedAt: true,
      },
    }),
};
