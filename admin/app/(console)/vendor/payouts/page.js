'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDate, formatPaise, humanize } from '@/lib/format';
import { useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';

const COLUMNS = [
  { id: 'at', header: 'Created', cell: (p) => formatDate(p.createdAt) },
  {
    id: 'amount',
    header: 'Amount',
    cell: (p) => <span className="font-medium">{formatPaise(p.amountPaise, { exact: true })}</span>,
  },
  { id: 'method', header: 'Method', cell: (p) => humanize(p.method) },
  { id: 'ref', header: 'Reference', cell: (p) => p.reference ?? '—' },
  { id: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
];

export default function VendorPayouts() {
  const statement = useQuery({
    queryKey: ['vendor-statement'],
    queryFn: () => api('/vendor/statement'),
  });
  const list = useList('vendor-payouts', '/vendor/payouts');
  return (
    <>
      <PageHeader
        title="Payouts"
        description="Earnings are released after delivery, the return window and quality check."
      />
      <section className="mb-5 rounded-xl border border-line bg-surface p-4 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Ready for payout</h2>
          <span className="text-xl font-semibold">
            {formatPaise(statement.data?.totalPaise ?? 0, { exact: true })}
          </span>
        </div>
        <ul className="mt-2 max-h-48 divide-y divide-line overflow-y-auto">
          {(statement.data?.lines ?? []).map((l, n) => (
            <li key={n} className="flex justify-between gap-2 py-1.5">
              <span className="truncate">
                {l.orderNumber} · {l.title}
              </span>
              <span>{formatPaise(l.amountPaise, { exact: true })}</span>
            </li>
          ))}
        </ul>
      </section>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        loading={list.loading}
        error={list.error}
        onRetry={list.refetch}
        meta={list.meta}
        onPage={list.setPage}
        empty="No payouts yet."
      />
    </>
  );
}
