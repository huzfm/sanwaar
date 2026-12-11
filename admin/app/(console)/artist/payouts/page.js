'use client';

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
  { id: 'n', header: 'Bookings', cell: (p) => p.lines?.length ?? '—' },
  { id: 'method', header: 'Method', cell: (p) => humanize(p.method) },
  { id: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
];

export default function ArtistPayouts() {
  const list = useList('artist-payouts', '/artist/payouts');
  return (
    <>
      <PageHeader
        title="Payouts"
        description="Completed bookings are paid out after the session."
      />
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
