'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDateTime, formatPaise, humanize } from '@/lib/format';
import { useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SearchFilter } from '@/components/admin/filters';

const COLUMNS = [
  {
    id: 'at',
    header: 'When',
    cell: (e) => <span className="whitespace-nowrap text-xs">{formatDateTime(e.createdAt)}</span>,
  },
  {
    id: 'txn',
    header: 'Transaction',
    cell: (e) => (
      <span className="text-xs">
        {humanize(e.txnType)} <span className="text-ink-muted">{e.txnId.slice(0, 8)}</span>
      </span>
    ),
  },
  { id: 'account', header: 'Account', cell: (e) => <code className="text-xs">{e.account}</code> },
  {
    id: 'dr',
    header: 'Debit',
    className: 'text-right',
    cell: (e) => (e.direction === 'DEBIT' ? formatPaise(e.amountPaise, { exact: true }) : ''),
  },
  {
    id: 'cr',
    header: 'Credit',
    className: 'text-right',
    cell: (e) => (e.direction === 'CREDIT' ? formatPaise(e.amountPaise, { exact: true }) : ''),
  },
  {
    id: 'memo',
    header: 'Memo',
    cell: (e) => <span className="text-xs text-ink-muted">{e.memo}</span>,
  },
];

export default function ReportsPage() {
  const balances = useQuery({
    queryKey: ['ledger-balances'],
    queryFn: () => api('/admin/ledger/balances'),
  });
  const list = useList('ledger', '/admin/ledger', { limit: 50 });
  const totals = (balances.data ?? []).reduce(
    (m, b) => ((m[b.account] = (m[b.account] ?? 0) + b.balancePaise), m),
    {},
  );
  return (
    <>
      <PageHeader
        title="Reports & ledger"
        description="Double-entry ledger. Every money movement is a balanced pair of rows; debits minus credits per account."
      />
      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Account balances">
        {Object.entries(totals).map(([acc, bal]) => (
          <div key={acc} className="rounded-xl border border-line bg-surface p-3">
            <p className="text-xs text-ink-muted uppercase">{humanize(acc)}</p>
            <p className="mt-1 text-lg font-semibold">
              {formatPaise(Math.abs(bal), { exact: true })}{' '}
              <span className="text-xs font-normal text-ink-muted">{bal >= 0 ? 'Dr' : 'Cr'}</span>
            </p>
          </div>
        ))}
        {balances.data?.length === 0 ? (
          <p className="text-sm text-ink-muted">No ledger entries yet.</p>
        ) : null}
      </section>
      <FilterBar>
        <SearchFilter
          label="Account"
          value={list.filters.account}
          onChange={(v) => list.setFilter('account', v)}
          placeholder="e.g. VENDOR_PAYABLE"
        />
      </FilterBar>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        loading={list.loading}
        error={list.error}
        onRetry={list.refetch}
        meta={list.meta}
        onPage={list.setPage}
      />
    </>
  );
}
