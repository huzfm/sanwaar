'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDateTime, formatPaise, humanize } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const addr = (a) =>
  a ? [a.name ?? a.label, a.line1, a.city, a.pincode].filter(Boolean).join(', ') : '—';
const COLUMNS = [
  {
    id: 'type',
    header: 'Task',
    cell: (t) => (
      <div>
        <p className="font-medium">{humanize(t.type)}</p>
        <p className="text-xs text-ink-muted">Order {t.orderNumber}</p>
      </div>
    ),
  },
  {
    id: 'route',
    header: 'Route',
    cell: (t) => (
      <div className="max-w-72 text-xs">
        <p className="truncate">
          <span className="text-ink-muted">From</span> {addr(t.from)}
        </p>
        <p className="truncate">
          <span className="text-ink-muted">To</span> {addr(t.to)}
        </p>
      </div>
    ),
  },
  {
    id: 'items',
    header: 'Items',
    cell: (t) => <span className="text-xs">{t.items.map((i) => i.title).join(', ')}</span>,
  },
  {
    id: 'cod',
    header: 'COD',
    cell: (t) => (t.codAmountPaise ? formatPaise(t.codAmountPaise) : '—'),
  },
  {
    id: 'who',
    header: 'Executive',
    cell: (t) => t.assignee?.name ?? <span className="text-ink-muted">Unassigned</span>,
  },
  {
    id: 'when',
    header: 'Scheduled',
    cell: (t) => (
      <span className="whitespace-nowrap text-ink-muted">{formatDateTime(t.scheduledFor)}</span>
    ),
  },
  { id: 'status', header: 'Status', cell: (t) => <StatusBadge status={t.status} /> },
];

export default function TasksPage() {
  const focus = useSearchParams().get('focus');
  const list = useList('admin-tasks', '/admin/tasks', { status: focus ? undefined : 'UNASSIGNED' });
  const [selected, setSelected] = useState(focus ? { id: focus } : null);
  return (
    <>
      <PageHeader
        title="Delivery tasks"
        description="Assign pickups, deliveries and returns. Executives see only what they need to finish the job."
      />
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['UNASSIGNED', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELLED']}
        />
        <SelectFilter
          label="Type"
          value={list.filters.type}
          onChange={(v) => list.setFilter('type', v)}
          options={[
            'PICKUP_FROM_VENDOR',
            'DELIVER_TO_CUSTOMER',
            'RETURN_PICKUP',
            'RETURN_TO_VENDOR',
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
        onRowClick={setSelected}
        empty="No tasks match."
      />
      {selected ? <TaskDialog id={selected.id} onClose={() => setSelected(null)} /> : null}
    </>
  );
}

function TaskDialog({ id, onClose }) {
  const { data: t } = useQuery({
    queryKey: ['admin-task', id],
    queryFn: () => api(`/admin/tasks/${id}`),
  });
  const { data: execs = [] } = useQuery({
    queryKey: ['executives'],
    queryFn: () => api('/admin/executives'),
    staleTime: 60_000,
  });
  const [assignee, setAssignee] = useState('');
  const [when, setWhen] = useState('');
  const [proof, setProof] = useState(null);
  const inv = ['admin-tasks', 'admin-task', 'dashboard', 'admin-order'];
  const assign = useAction(
    () =>
      api(`/admin/tasks/${id}/assign`, {
        method: 'POST',
        body: {
          assigneeId: assignee || t.assignee?.id,
          ...(when ? { scheduledFor: new Date(when).toISOString() } : {}),
        },
      }),
    { invalidate: inv, success: 'Task assigned' },
  );
  const cancel = useAction(() => api(`/admin/tasks/${id}/cancel`, { method: 'POST' }), {
    invalidate: inv,
    success: 'Task cancelled',
    onSuccess: onClose,
  });
  const loadProof = useAction(() => api(`/admin/tasks/${id}/proof`), { onSuccess: setProof });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={t ? `${humanize(t.type)} · ${t.orderNumber}` : 'Task'}
        className="max-w-xl"
      >
        {!t ? (
          <div className="h-40 animate-pulse rounded bg-muted" />
        ) : (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-2">
              <StatusBadge status={t.status} />
              {t.requiresOtp ? (
                <span className="text-xs text-ink-muted">Customer OTP required</span>
              ) : null}
            </div>
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-ink-muted">From</dt>
                <dd>{addr(t.from)}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">To</dt>
                <dd>{addr(t.to)}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Items</dt>
                <dd>{t.items.map((i) => `${i.title} (${i.size})`).join(', ')}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Cash to collect</dt>
                <dd>
                  {t.codAmountPaise ? formatPaise(t.codAmountPaise) : 'None'}
                  {t.codCollected ? ` · collected ${formatPaise(t.codCollected.amountPaise)}` : ''}
                </dd>
              </div>
            </dl>
            {t.failureReason ? (
              <p className="rounded-lg bg-danger-tint p-2 text-danger-ink">
                Failed: {t.failureReason}
              </p>
            ) : null}
            {['UNASSIGNED', 'ASSIGNED'].includes(t.status) ? (
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <div>
                  <label htmlFor="exec" className="text-xs text-ink-muted">
                    Executive
                  </label>
                  <NativeSelect
                    id="exec"
                    value={assignee || t.assignee?.id || ''}
                    onChange={(e) => setAssignee(e.target.value)}
                  >
                    <option value="">Choose…</option>
                    {execs.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name || e.phone}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div>
                  <label htmlFor="when" className="text-xs text-ink-muted">
                    Schedule
                  </label>
                  <Input
                    id="when"
                    type="datetime-local"
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                  />
                </div>
                <Button
                  disabled={!(assignee || t.assignee?.id) || assign.isPending}
                  onClick={() => assign.mutate()}
                >
                  {t.assignee ? 'Reassign' : 'Assign'}
                </Button>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {t.status === 'COMPLETED' ? (
                <Button size="sm" variant="outline" onClick={() => loadProof.mutate()}>
                  View proof
                </Button>
              ) : null}
              {['UNASSIGNED', 'ASSIGNED'].includes(t.status) ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger-ink"
                  onClick={() => cancel.mutate()}
                >
                  Cancel task
                </Button>
              ) : null}
            </div>
            {proof ? (
              <div className="flex flex-wrap gap-2">
                {proof.length ? (
                  proof.map((u, i) => (
                    <a
                      key={i}
                      href={u}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brand underline"
                    >
                      Proof {i + 1}
                    </a>
                  ))
                ) : (
                  <span className="text-ink-muted">No photos uploaded.</span>
                )}
              </div>
            ) : null}
            {t.notes ? <p className="text-ink-muted">Notes: {t.notes}</p> : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
