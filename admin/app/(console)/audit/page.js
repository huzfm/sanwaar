'use client';

import { formatDateTime, humanize } from '@/lib/format';
import { useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SearchFilter } from '@/components/admin/filters';

const COLUMNS = [
  {
    id: 'at',
    header: 'When',
    cell: (a) => <span className="whitespace-nowrap">{formatDateTime(a.createdAt)}</span>,
  },
  { id: 'action', header: 'Action', cell: (a) => <code className="text-xs">{a.action}</code> },
  {
    id: 'actor',
    header: 'Actor',
    cell: (a) => (
      <span className="text-xs">
        {a.actorRole ? humanize(a.actorRole) : 'System'}{' '}
        {a.actorId ? <span className="text-ink-muted">{a.actorId.slice(0, 8)}</span> : null}
      </span>
    ),
  },
  {
    id: 'entity',
    header: 'Entity',
    cell: (a) => (
      <span className="text-xs">
        {a.entityType} <span className="text-ink-muted">{a.entityId?.slice(0, 12)}</span>
      </span>
    ),
  },
  {
    id: 'meta',
    header: 'Details',
    cell: (a) => (
      <code
        className="block max-w-md truncate text-xs text-ink-muted"
        title={JSON.stringify(a.metadata)}
      >
        {a.metadata ? JSON.stringify(a.metadata) : ''}
      </code>
    ),
  },
  { id: 'ip', header: 'IP', cell: (a) => <span className="text-xs text-ink-muted">{a.ip}</span> },
];

export default function AuditPage() {
  const list = useList('audit', '/admin/audit', { limit: 50 });
  return (
    <>
      <PageHeader
        title="Audit log"
        description="Append-only record of logins, approvals, money movements, settings and data access."
      />
      <FilterBar>
        <SearchFilter
          label="Action (e.g. product.approved)"
          value={list.filters.action}
          onChange={(v) => list.setFilter('action', v)}
        />
        <SearchFilter
          label="Entity type"
          value={list.filters.entityType}
          onChange={(v) => list.setFilter('entityType', v)}
        />
        <SearchFilter
          label="Entity ID"
          value={list.filters.entityId}
          onChange={(v) => list.setFilter('entityId', v)}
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
