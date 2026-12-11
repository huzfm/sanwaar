'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDateTime, formatPaise } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const name = (u) => [u?.firstName, u?.lastName].filter(Boolean).join(' ') || '—';
const COLUMNS = [
  { id: 'exec', header: 'Executive', cell: (d) => name(d.executive) },
  {
    id: 'declared',
    header: 'Declared',
    cell: (d) => formatPaise(d.declaredPaise, { exact: true }),
  },
  {
    id: 'received',
    header: 'Received',
    cell: (d) => (d.receivedPaise != null ? formatPaise(d.receivedPaise, { exact: true }) : '—'),
  },
  { id: 'n', header: 'Collections', cell: (d) => d._count?.collections ?? '—' },
  { id: 'ref', header: 'Reference', cell: (d) => d.reference ?? '—' },
  {
    id: 'status',
    header: 'Status',
    cell: (d) => <StatusBadge status={d.status === 'SUBMITTED' ? 'PENDING' : d.status} />,
  },
  {
    id: 'at',
    header: 'Submitted',
    cell: (d) => <span className="text-ink-muted">{formatDateTime(d.createdAt)}</span>,
  },
];

export default function CodPage() {
  const list = useList('cod-deposits', '/admin/cod/deposits', { status: 'SUBMITTED' });
  const outstanding = useQuery({
    queryKey: ['cod-outstanding'],
    queryFn: () => api('/admin/cod/outstanding'),
  });
  const [sel, setSel] = useState(null);
  return (
    <>
      <PageHeader
        title="COD reconciliation"
        description="Match cash handed in by executives against what they collected. Every reconciliation is audited."
      />
      <section
        className="mb-6 rounded-xl border border-line bg-surface p-4 text-sm"
        aria-labelledby="out-h"
      >
        <h2 id="out-h" className="font-medium">
          Cash with executives
        </h2>
        <ul className="mt-2 grid gap-2 sm:grid-cols-3">
          {(outstanding.data ?? []).map((e) => (
            <li key={e.executiveId} className="rounded-lg border border-line p-3">
              <p className="font-medium">{e.name || 'Executive'}</p>
              <p className="text-ink-muted">
                In hand {formatPaise(e.inHandPaise)} · deposited {formatPaise(e.depositedPaise)}
              </p>
            </li>
          ))}
          {outstanding.data?.length === 0 ? (
            <li className="text-ink-muted">No cash outstanding.</li>
          ) : null}
        </ul>
      </section>
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={[
            ['SUBMITTED', 'Awaiting reconciliation'],
            ['RECONCILED', 'Reconciled'],
            ['DISCREPANCY', 'Discrepancy'],
          ]}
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
      {sel ? <ReconcileDialog dep={sel} onClose={() => setSel(null)} /> : null}
    </>
  );
}

function ReconcileDialog({ dep, onClose }) {
  const [received, setReceived] = useState(String(dep.declaredPaise / 100));
  const [notes, setNotes] = useState('');
  const [recovered, setRecovered] = useState('');
  const inv = ['cod-deposits', 'cod-outstanding', 'dashboard'];
  const reconcile = useAction(
    () =>
      api(`/admin/cod/deposits/${dep.id}/reconcile`, {
        method: 'POST',
        body: { receivedPaise: Math.round(Number(received) * 100), notes: notes || undefined },
      }),
    { invalidate: inv, success: 'Reconciled', onSuccess: onClose },
  );
  const resolve = useAction(
    (writeOff) =>
      api(`/admin/cod/deposits/${dep.id}/resolve`, {
        method: 'POST',
        body: {
          recoveredPaise: recovered ? Math.round(Number(recovered) * 100) : undefined,
          writeOff,
          notes,
        },
      }),
    { invalidate: inv, success: 'Discrepancy resolved', onSuccess: onClose },
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={`Deposit from ${name(dep.executive)}`}
        description={`Declared ${formatPaise(dep.declaredPaise, { exact: true })}${dep.reference ? ` · ref ${dep.reference}` : ''}`}
      >
        {dep.status === 'SUBMITTED' ? (
          <div className="space-y-3 text-sm">
            <div>
              <label htmlFor="rcv" className="font-medium">
                Cash received (₹)
              </label>
              <Input
                id="rcv"
                inputMode="decimal"
                value={received}
                onChange={(e) => setReceived(e.target.value.replace(/[^\d.]/g, ''))}
              />
            </div>
            <div>
              <label htmlFor="rn" className="font-medium">
                Notes
              </label>
              <Textarea id="rn" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <Button
              className="w-full"
              disabled={!received || reconcile.isPending}
              onClick={() => reconcile.mutate()}
            >
              Confirm
            </Button>
            <p className="text-xs text-ink-muted">
              A short amount marks the deposit as a discrepancy and raises a risk flag.
            </p>
          </div>
        ) : dep.status === 'DISCREPANCY' ? (
          <div className="space-y-3 text-sm">
            <p>
              Received {formatPaise(dep.receivedPaise ?? 0, { exact: true })} — short by{' '}
              {formatPaise(dep.declaredPaise - (dep.receivedPaise ?? 0), { exact: true })}.
            </p>
            <div>
              <label htmlFor="rec" className="font-medium">
                Recovered since (₹)
              </label>
              <Input
                id="rec"
                inputMode="decimal"
                value={recovered}
                onChange={(e) => setRecovered(e.target.value.replace(/[^\d.]/g, ''))}
              />
            </div>
            <div>
              <label htmlFor="rn2" className="font-medium">
                Resolution notes
              </label>
              <Textarea id="rn2" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                disabled={notes.length < 3 || resolve.isPending}
                onClick={() => resolve.mutate(false)}
              >
                Record recovery
              </Button>
              <Button
                variant="outline"
                className="text-danger-ink"
                disabled={notes.length < 3 || resolve.isPending}
                onClick={() => resolve.mutate(true)}
              >
                Write off
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm">
            Reconciled {formatDateTime(dep.reconciledAt)} · received{' '}
            {formatPaise(dep.receivedPaise ?? 0, { exact: true })}.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
