'use client';

import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const COLUMNS = [
  {
    id: 'subject',
    header: 'Subject',
    cell: (t) => (
      <div>
        <p className="font-medium">{t.subject}</p>
        <p className="max-w-md truncate text-xs text-ink-muted">{t.message}</p>
      </div>
    ),
  },
  {
    id: 'from',
    header: 'From',
    cell: (t) => (
      <span className="text-ink-muted">
        {t.name ?? (t.userId ? 'Signed-in customer' : '—')} {t.contact ? `· ${t.contact}` : ''}
      </span>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    cell: (t) => <StatusBadge status={t.status === 'OPEN' ? 'PENDING' : t.status} />,
  },
  {
    id: 'at',
    header: 'Received',
    cell: (t) => (
      <span className="whitespace-nowrap text-ink-muted">{formatDateTime(t.createdAt)}</span>
    ),
  },
];

export default function SupportPage() {
  const list = useList('admin-tickets', '/admin/support', { status: 'OPEN' });
  const [sel, setSel] = useState(null);
  return (
    <>
      <PageHeader title="Support" />
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']}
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
        onRowClick={setSel}
      />
      {sel ? <TicketDialog t={sel} onClose={() => setSel(null)} /> : null}
    </>
  );
}

function TicketDialog({ t, onClose }) {
  const [resolution, setResolution] = useState(t.resolution ?? '');
  const m = useAction(
    (status) =>
      api(`/admin/support/${t.id}`, {
        method: 'PATCH',
        body: { status, resolution: resolution || undefined },
      }),
    { invalidate: ['admin-tickets', 'dashboard'], success: 'Ticket updated', onSuccess: onClose },
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={t.subject}
        description={`${t.name ?? ''} ${t.contact ?? ''} · ${formatDateTime(t.createdAt)}`}
        className="max-w-xl"
      >
        <p className="text-sm whitespace-pre-line">{t.message}</p>
        {t.orderId ? (
          <Link
            className="mt-2 inline-block text-sm text-brand underline"
            href={`/orders/${t.orderId}`}
          >
            Open related order
          </Link>
        ) : null}
        <label htmlFor="res" className="mt-4 block text-sm font-medium">
          Resolution / internal notes
        </label>
        <Textarea
          id="res"
          className="mt-1"
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
        />
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => m.mutate('IN_PROGRESS')}
            disabled={m.isPending}
          >
            In progress
          </Button>
          <Button size="sm" onClick={() => m.mutate('RESOLVED')} disabled={m.isPending}>
            Resolved
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => m.mutate('CLOSED')}
            disabled={m.isPending}
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
