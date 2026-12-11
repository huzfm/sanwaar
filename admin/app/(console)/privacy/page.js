'use client';

import { api } from '@/lib/api';
import { formatDateTime, humanize } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';

export default function PrivacyPage() {
  const list = useList('data-requests', '/admin/data-requests', { status: 'PENDING' });
  const decide = useAction(
    ({ r, approve }) =>
      api(`/admin/data-requests/${r.id}/decide`, {
        method: 'POST',
        body: { approve, reason: approve ? undefined : 'Open orders or legal retention' },
      }),
    { invalidate: ['data-requests'], success: 'Request updated' },
  );
  const columns = [
    { id: 'type', header: 'Request', cell: (r) => humanize(r.type) },
    {
      id: 'user',
      header: 'User',
      cell: (r) => (
        <span className="text-xs text-ink-muted">
          {r.user
            ? [r.user.firstName, r.user.phone ?? r.user.email].filter(Boolean).join(' · ')
            : r.userId.slice(0, 8)}
        </span>
      ),
    },
    { id: 'reason', header: 'Reason', cell: (r) => r.reason ?? '—' },
    { id: 'at', header: 'Received', cell: (r) => formatDateTime(r.createdAt) },
    { id: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
    {
      id: 'act',
      header: '',
      cell: (r) =>
        r.status === 'PENDING' ? (
          <span className="flex gap-1">
            <Button size="xs" onClick={() => decide.mutate({ r, approve: true })}>
              Approve
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => decide.mutate({ r, approve: false })}
            >
              Decline
            </Button>
          </span>
        ) : null,
    },
  ];
  return (
    <>
      <PageHeader
        title="Data requests"
        description="DPDP Act requests. Approving a deletion anonymises the account; invoices are kept for the legal retention period."
      />
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['PENDING', 'COMPLETED', 'REJECTED']}
        />
      </FilterBar>
      <DataTable
        columns={columns}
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
