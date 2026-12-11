'use client';

import { Star } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SelectFilter } from '@/components/admin/filters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function ReviewsPage() {
  const list = useList('admin-reviews', '/admin/reviews');
  const mod = useAction(
    (r) =>
      api(`/admin/reviews/${r.id}/moderate`, {
        method: 'POST',
        body: { status: r.status === 'PUBLISHED' ? 'HIDDEN' : 'PUBLISHED' },
      }),
    { invalidate: ['admin-reviews'], success: 'Review updated' },
  );
  const columns = [
    {
      id: 'rating',
      header: 'Rating',
      cell: (r) => (
        <span className="inline-flex items-center gap-1">
          <Star className="size-4 fill-marigold text-marigold" aria-hidden />
          {r.rating}
        </span>
      ),
    },
    { id: 'for', header: 'For', cell: (r) => r.product?.title ?? r.artist?.displayName },
    {
      id: 'text',
      header: 'Review',
      cell: (r) => (
        <div className="max-w-md">
          <p className="font-medium">{r.title}</p>
          <p className="line-clamp-2 text-xs text-ink-muted">{r.body}</p>
        </div>
      ),
    },
    { id: 'by', header: 'By', cell: (r) => r.user?.firstName },
    { id: 'at', header: 'Date', cell: (r) => formatDate(r.createdAt) },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge variant={r.status === 'PUBLISHED' ? 'approved' : 'rejected'}>
          {r.status === 'PUBLISHED' ? 'Published' : 'Hidden'}
        </Badge>
      ),
    },
    {
      id: 'act',
      header: '',
      cell: (r) => (
        <Button size="xs" variant="outline" disabled={mod.isPending} onClick={() => mod.mutate(r)}>
          {r.status === 'PUBLISHED' ? 'Hide' : 'Publish'}
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Reviews"
        description="Reviews come only from delivered orders and completed bookings. Hide anything abusive or containing contact details."
      />
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['PUBLISHED', 'HIDDEN']}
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
