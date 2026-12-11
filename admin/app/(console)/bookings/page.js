'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { formatDateTime, formatPaise, humanize } from '@/lib/format';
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
    id: 'no',
    header: 'Booking',
    cell: (b) => <span className="font-medium">{b.bookingNumber}</span>,
  },
  {
    id: 'artist',
    header: 'Artist / service',
    cell: (b) => (
      <div>
        <p>{b.artist?.displayName}</p>
        <p className="text-xs text-ink-muted">{b.service?.name}</p>
      </div>
    ),
  },
  {
    id: 'customer',
    header: 'Customer',
    cell: (b) => (
      <div>
        <p>{[b.customer?.firstName, b.customer?.lastName].filter(Boolean).join(' ')}</p>
        <p className="text-xs text-ink-muted">{b.customer?.phone}</p>
      </div>
    ),
  },
  {
    id: 'when',
    header: 'When',
    cell: (b) => <span className="whitespace-nowrap">{formatDateTime(b.startsAt)}</span>,
  },
  { id: 'where', header: 'Where', cell: (b) => humanize(b.locationType) },
  { id: 'total', header: 'Total', cell: (b) => formatPaise(b.totalPaise) },
  { id: 'status', header: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
];

export default function BookingsPage() {
  const list = useList('admin-bookings', '/admin/artist-bookings');
  const [sel, setSel] = useState(null);
  return (
    <>
      <PageHeader title="Artist bookings" />
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']}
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
      {sel ? <BookingDialog b={sel} onClose={() => setSel(null)} /> : null}
    </>
  );
}

function BookingDialog({ b, onClose }) {
  const [reason, setReason] = useState('');
  const inv = ['admin-bookings', 'dashboard'];
  const cancel = useAction(
    () => api(`/admin/artist-bookings/${b.id}/cancel`, { method: 'POST', body: { reason } }),
    { invalidate: inv, success: 'Booking cancelled with a full refund', onSuccess: onClose },
  );
  const finish = useAction(
    (outcome) =>
      api(`/admin/artist-bookings/${b.id}/finish`, { method: 'POST', body: { outcome } }),
    { invalidate: inv, success: 'Booking updated', onSuccess: onClose },
  );
  const past = new Date(b.startsAt) < new Date();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={`Booking ${b.bookingNumber}`}
        description={`${b.artist?.displayName} · ${b.service?.name} · ${formatDateTime(b.startsAt)}`}
      >
        {b.status === 'CONFIRMED' && past ? (
          <div className="mb-4 grid grid-cols-2 gap-2">
            <Button onClick={() => finish.mutate('COMPLETED')} disabled={finish.isPending}>
              Mark completed
            </Button>
            <Button
              variant="outline"
              onClick={() => finish.mutate('NO_SHOW')}
              disabled={finish.isPending}
            >
              Customer no-show
            </Button>
          </div>
        ) : null}
        {['PENDING', 'CONFIRMED'].includes(b.status) ? (
          <div className="space-y-2">
            <Textarea
              aria-label="Cancellation reason"
              placeholder="Reason (shared with the customer)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <Button
              variant="destructive"
              size="sm"
              disabled={reason.length < 3 || cancel.isPending}
              onClick={() => cancel.mutate()}
            >
              Cancel booking (full refund)
            </Button>
          </div>
        ) : (
          <p className="text-sm text-ink-muted">
            No actions for a {humanize(b.status).toLowerCase()} booking.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
