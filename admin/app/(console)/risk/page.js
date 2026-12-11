'use client';

import { api } from '@/lib/api';
import { formatDateTime, humanize } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SelectFilter } from '@/components/admin/filters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function RiskPage() {
  const list = useList('admin-risk', '/admin/risk-flags', { open: 'true' });
  const resolve = useAction((f) => api(`/admin/risk-flags/${f.id}/resolve`, { method: 'POST' }), {
    invalidate: ['admin-risk', 'dashboard'],
    success: 'Flag resolved',
  });
  const columns = [
    {
      id: 'type',
      header: 'Signal',
      cell: (f) => <Badge variant="rejected">{humanize(f.type)}</Badge>,
    },
    {
      id: 'who',
      header: 'Account',
      cell: (f) =>
        f.user
          ? `${[f.user.firstName, f.user.lastName].filter(Boolean).join(' ')} · ${f.user.phone ?? f.user.email ?? ''}`
          : f.userId.slice(0, 8),
    },
    {
      id: 'details',
      header: 'Details',
      cell: (f) => (
        <code className="text-xs text-ink-muted">
          {f.details ? JSON.stringify(f.details).slice(0, 120) : '—'}
        </code>
      ),
    },
    {
      id: 'at',
      header: 'Raised',
      cell: (f) => (
        <span className="whitespace-nowrap text-ink-muted">{formatDateTime(f.createdAt)}</span>
      ),
    },
    {
      id: 'act',
      header: '',
      cell: (f) =>
        f.resolvedAt ? (
          <span className="text-xs text-ink-muted">Resolved</span>
        ) : (
          <Button
            size="xs"
            variant="outline"
            disabled={resolve.isPending}
            onClick={() => resolve.mutate(f)}
          >
            Resolve
          </Button>
        ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Risk flags"
        description="Automatic signals: repeated failed payments, many cancellations, refused COD deliveries and cash shortfalls."
      />
      <FilterBar>
        <SelectFilter
          label="Show"
          value={list.filters.open}
          onChange={(v) => list.setFilter('open', v ?? 'true')}
          options={[
            ['true', 'Open only'],
            ['false', 'All flags'],
          ]}
          all="Open only"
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
        empty="No open risk flags."
      />
    </>
  );
}
