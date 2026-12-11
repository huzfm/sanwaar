'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { formatDate, formatPaise, humanize } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const COLUMNS = [
  { id: 'payee', header: 'Payee', cell: (p) => humanize(p.payeeType) },
  {
    id: 'amount',
    header: 'Amount',
    cell: (p) => <span className="font-medium">{formatPaise(p.amountPaise, { exact: true })}</span>,
  },
  { id: 'method', header: 'Method', cell: (p) => humanize(p.method) },
  { id: 'lines', header: 'Lines', cell: (p) => p.lines?.length ?? '—' },
  { id: 'ref', header: 'Reference', cell: (p) => p.reference ?? '—' },
  { id: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
  {
    id: 'at',
    header: 'Created',
    cell: (p) => <span className="text-ink-muted">{formatDate(p.createdAt)}</span>,
  },
];

export default function PayoutsPage() {
  const list = useList('admin-payouts', '/admin/payouts', { status: 'PENDING' });
  const [sel, setSel] = useState(null);
  return (
    <>
      <PageHeader
        title="Payouts"
        description="Vendor and artist payouts. Razorpay Route transfers settle automatically; manual payouts need a reference."
      />
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED']}
        />
        <SelectFilter
          label="Payee"
          value={list.filters.payeeType}
          onChange={(v) => list.setFilter('payeeType', v)}
          options={['VENDOR', 'ARTIST']}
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
      {sel ? <PayoutDialog p={sel} onClose={() => setSel(null)} /> : null}
    </>
  );
}

function PayoutDialog({ p, onClose }) {
  const [ref, setRef] = useState(p.reference ?? '');
  const m = useAction(
    (status) =>
      api(`/admin/payouts/${p.id}/status`, {
        method: 'POST',
        body: { status, reference: ref || undefined },
      }),
    { invalidate: ['admin-payouts'], success: 'Payout updated', onSuccess: onClose },
  );
  const open = ['PENDING', 'PROCESSING', 'FAILED'].includes(p.status);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={`${humanize(p.payeeType)} payout · ${formatPaise(p.amountPaise, { exact: true })}`}
        description={`${humanize(p.status)} · ${humanize(p.method)}`}
      >
        <ul className="max-h-48 divide-y divide-line overflow-y-auto text-sm">
          {(p.lines ?? []).map((l) => (
            <li key={l.id} className="flex justify-between gap-2 py-1.5">
              <span className="truncate">
                {l.orderNumber ?? l.bookingNumber} {l.title ? `· ${l.title}` : ''}
              </span>
              <span>{formatPaise(l.amountPaise, { exact: true })}</span>
            </li>
          ))}
        </ul>
        {open ? (
          <div className="mt-4 space-y-2">
            <Input
              aria-label="Bank or UPI reference"
              placeholder="UTR / reference"
              value={ref}
              onChange={(e) => setRef(e.target.value)}
            />
            <div className="grid grid-cols-3 gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => m.mutate('PROCESSING')}
                disabled={m.isPending}
              >
                Processing
              </Button>
              <Button size="sm" onClick={() => m.mutate('PAID')} disabled={!ref || m.isPending}>
                Mark paid
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-danger-ink"
                onClick={() => m.mutate('CANCELLED')}
                disabled={m.isPending}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
