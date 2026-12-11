'use client';

import { formatDate, formatPaise } from '@/lib/format';
import { useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';

const COLUMNS = [
  { id: 'no', header: 'Order', cell: (i) => <span className="font-medium">{i.orderNumber}</span> },
  {
    id: 'item',
    header: 'Item',
    cell: (i) => (
      <div>
        <p>{i.title}</p>
        <p className="text-xs text-ink-muted">
          Size {i.size} ·{' '}
          {i.mode === 'RENT'
            ? `rent ${formatDate(i.rentStart)} – ${formatDate(i.rentEnd)}`
            : 'sale'}
        </p>
      </div>
    ),
  },
  {
    id: 'cust',
    header: 'Customer',
    cell: (i) => (
      <span className="text-ink-muted">
        {i.customer.firstName}
        {i.customer.city ? `, ${i.customer.city}` : ''}
      </span>
    ),
  },
  { id: 'price', header: 'Price', cell: (i) => formatPaise(i.unitPricePaise) },
  {
    id: 'payable',
    header: 'Your payout',
    cell: (i) => (
      <span className="font-medium">
        {formatPaise(i.vendorPayablePaise + (i.vendorAdjustmentPaise ?? 0))}
      </span>
    ),
  },
  { id: 'status', header: 'Status', cell: (i) => <StatusBadge status={i.status} /> },
  { id: 'paid', header: 'Paid out', cell: (i) => (i.paidOut ? 'Yes' : '—') },
];

export default function VendorOrders() {
  const list = useList('vendor-orders', '/vendor/orders');
  return (
    <>
      <PageHeader
        title="Orders"
        description="Our delivery team collects items from you after an order is confirmed. Keep pieces ready, pressed and packed."
      />
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        loading={list.loading}
        error={list.error}
        onRetry={list.refetch}
        meta={list.meta}
        onPage={list.setPage}
        empty="No orders yet."
      />
    </>
  );
}
