'use client';

import { api } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SearchFilter } from '@/components/admin/filters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function CustomersPage() {
  const list = useList('admin-customers', '/admin/customers');
  const toggle = useAction(
    (u) =>
      api(`/admin/customers/${u.id}/cod-block`, {
        method: 'POST',
        body: { blocked: !u.codBlocked },
      }),
    {
      invalidate: ['admin-customers'],
      success: (_r, u) => (u.codBlocked ? 'COD re-enabled' : 'COD blocked'),
    },
  );
  const columns = [
    {
      id: 'name',
      header: 'Customer',
      cell: (u) => (
        <span className="font-medium">
          {[u.firstName, u.lastName].filter(Boolean).join(' ') || '—'}
        </span>
      ),
    },
    {
      id: 'contact',
      header: 'Contact',
      cell: (u) => (
        <span className="text-ink-muted">{[u.phone, u.email].filter(Boolean).join(' · ')}</span>
      ),
    },
    { id: 'joined', header: 'Joined', cell: (u) => formatDate(u.createdAt) },
    {
      id: 'last',
      header: 'Last sign-in',
      cell: (u) => <span className="text-ink-muted">{formatDateTime(u.lastLoginAt)}</span>,
    },
    {
      id: 'cod',
      header: 'COD',
      cell: (u) =>
        u.codBlocked ? (
          <Badge variant="rejected">Blocked</Badge>
        ) : (
          <Badge variant="approved">Allowed</Badge>
        ),
    },
    {
      id: 'act',
      header: '',
      cell: (u) => (
        <Button
          size="xs"
          variant="outline"
          disabled={toggle.isPending}
          onClick={() => toggle.mutate(u)}
        >
          {u.codBlocked ? 'Allow COD' : 'Block COD'}
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Customers"
        description="Search customers and manage cash-on-delivery access."
      />
      <FilterBar>
        <SearchFilter
          label="Name, phone or email"
          value={list.filters.q}
          onChange={(v) => list.setFilter('q', v)}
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
