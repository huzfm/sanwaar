'use client';

import { WorkspaceLoading, WorkspaceError } from '@/components/admin/request-state';

import Link from 'next/link';
import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDate, formatDateTime, formatPaise, humanize } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';
import { UploadInput } from '@/components/admin/upload-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';

const QC_CHECKS = {
  stitching: 'Stitching & seams intact',
  stains: 'No stains or marks',
  embellishments: 'Embellishments complete',
  size: 'Size label matches',
  packaging: 'Packed with care tag',
};

export default function OrderAdmin({ params }) {
  const { id } = use(params);
  const {
    data: o,
    isPending,
    refetch,
    error,
  } = useQuery({ queryKey: ['admin-order', id], queryFn: () => api(`/admin/orders/${id}`) });
  const [reason, setReason] = useState('');
  const inv = { invalidate: ['admin-order', 'admin-orders', 'dashboard', 'admin-tasks'] };
  const cancel = useAction(
    () => api(`/admin/orders/${id}/cancel`, { method: 'POST', body: { reason } }),
    { ...inv, success: 'Order cancelled and refunds started' },
  );
  const reschedule = useAction(
    () => api(`/admin/orders/${id}/reschedule-delivery`, { method: 'POST' }),
    { ...inv, success: 'New delivery task created' },
  );

  if (isPending) return <WorkspaceLoading label="this order" />;
  if (error) return <WorkspaceError label="this order" error={error} retry={refetch} />;

  const a = o.shippingAddress;

  return (
    <>
      <Link href="/orders" className="text-sm text-brand hover:underline">
        ← Orders
      </Link>
      <PageHeader
        title={`Order ${o.orderNumber}`}
        description={`Placed ${formatDateTime(o.placedAt ?? o.createdAt)} · ${o.paymentMethod} · ${humanize(o.paymentStatus)}`}
      >
        <StatusBadge status={o.status} />
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {o.items.map((i) => (
            <ItemCard key={i.id} item={i} />
          ))}
          <section className="rounded-xl border border-line bg-surface p-4 text-sm">
            <h2 className="font-medium">Delivery tasks</h2>
            <ul className="mt-2 divide-y divide-line">
              {o.deliveryTasks.length ? (
                o.deliveryTasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {humanize(t.type)}{' '}
                      {t.assignee ? (
                        <span className="text-ink-muted">· {t.assignee.firstName}</span>
                      ) : null}
                    </span>
                    <span className="flex items-center gap-2">
                      <StatusBadge status={t.status} />
                      <Link className="text-brand hover:underline" href={`/tasks?focus=${t.id}`}>
                        Open
                      </Link>
                    </span>
                  </li>
                ))
              ) : (
                <li className="py-2 text-ink-muted">No tasks yet.</li>
              )}
            </ul>
            {o.deliveryTasks.some(
              (t) => t.type === 'DELIVER_TO_CUSTOMER' && t.status === 'FAILED',
            ) ? (
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={() => reschedule.mutate()}
                disabled={reschedule.isPending}
              >
                Reschedule delivery
              </Button>
            ) : null}
          </section>
        </div>
        <aside className="space-y-4">
          <section className="rounded-xl border border-line bg-surface p-4 text-sm">
            <h2 className="font-medium">Customer</h2>
            <p className="mt-1">
              {o.customer?.name}{' '}
              {o.customer?.codBlocked ? (
                <span className="text-xs text-danger-ink">(COD blocked)</span>
              ) : null}
            </p>
            <p className="text-ink-muted">
              {o.customer?.phone} · {o.customer?.email ?? 'no email'}
            </p>
            <h3 className="mt-3 font-medium">Ship to</h3>
            <p className="text-ink-muted">
              {a.name},{' '}
              {[a.line1, a.line2, a.landmark, a.city, a.pincode].filter(Boolean).join(', ')} ·{' '}
              {a.phone}
            </p>
          </section>
          <section className="rounded-xl border border-line bg-surface p-4 text-sm">
            <h2 className="font-medium">Money</h2>
            <dl className="mt-2 space-y-1">
              {[
                ['Items', o.itemsSubtotalPaise],
                ['Delivery', o.deliveryFeePaise],
                ['Deposits', o.depositPaise],
                ['Total', o.totalPaise],
                ['Paid', o.paidPaise],
                ['COD due', o.codPayablePaise],
                ['Refunded', o.refundedPaise],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <dt className="text-ink-muted">{k}</dt>
                  <dd>{formatPaise(v, { exact: true })}</dd>
                </div>
              ))}
            </dl>
            <h3 className="mt-3 font-medium">Payments</h3>
            <ul className="mt-1 space-y-1">
              {o.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-2">
                  <span className="text-ink-muted">
                    {p.provider} · {humanize(p.status)}
                  </span>
                  <span>{formatPaise(p.amountPaise)}</span>
                </li>
              ))}
            </ul>
          </section>
          {o.status !== 'CANCELLED' && o.status !== 'COMPLETED' ? (
            <section className="rounded-xl border border-danger/30 bg-surface p-4 text-sm">
              <label htmlFor="cancel-reason" className="font-medium">
                Cancel order
              </label>
              <Textarea
                id="cancel-reason"
                className="mt-1"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason (shared with the customer)"
              />
              <Button
                size="sm"
                variant="destructive"
                className="mt-2"
                disabled={reason.trim().length < 3 || cancel.isPending}
                onClick={() => cancel.mutate()}
              >
                Cancel and refund
              </Button>
              <p className="mt-1 text-xs text-ink-muted">
                Only possible before pickup from the vendor.
              </p>
            </section>
          ) : null}
        </aside>
      </div>
    </>
  );
}

function ItemCard({ item: i }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            {i.titleSnapshot}{' '}
            <span className="text-ink-muted">
              · size {i.size} ·{' '}
              {i.mode === 'RENT'
                ? `rent ${formatDate(i.rentStart)} – ${formatDate(i.rentEnd)}`
                : 'buy'}
            </span>
          </p>
          <p className="text-xs text-ink-muted">
            Vendor {i.vendor?.businessName} ({i.vendor?.vendorCode}) · payable{' '}
            {formatPaise(i.vendorPayablePaise)} · commission {formatPaise(i.commissionPaise)}
          </p>
        </div>
        <StatusBadge status={i.status} />
      </div>
      {i.deposit ? (
        <p className="mt-1 text-xs text-ink-muted">
          Deposit {formatPaise(i.deposit.amountPaise)} · {humanize(i.deposit.status)} ·{' '}
          {i.deposit.collectionMethod}
        </p>
      ) : null}
      <details className="mt-2">
        <summary className="cursor-pointer text-xs text-brand">
          History ({i.statusHistory.length})
        </summary>
        <ol className="mt-1 space-y-0.5 text-xs text-ink-muted">
          {i.statusHistory.map((h) => (
            <li key={h.id}>
              {formatDateTime(h.createdAt)} · {humanize(h.fromStatus ?? '')} →{' '}
              {humanize(h.toStatus)} {h.note ? `· ${h.note}` : ''}
            </li>
          ))}
        </ol>
      </details>
      <div className="mt-3 flex flex-wrap gap-2">
        {i.status === 'AT_HUB_QC' ? <QcDialog itemId={i.id} kind="outbound" /> : null}
        {i.status === 'RETURN_QC' ? (
          <QcDialog itemId={i.id} kind="return" deposit={i.deposit} />
        ) : null}
        {i.status === 'RETURN_REQUESTED' ? <ReturnDecision itemId={i.id} /> : null}
        {i.status === 'DISPUTED' ? <DisputeDialog itemId={i.id} /> : null}
        {i.qcChecks.length ? <QcPhotos itemId={i.id} count={i.qcChecks.length} /> : null}
      </div>
    </section>
  );
}

const INV = ['admin-order', 'admin-orders', 'dashboard', 'admin-tasks'];

function QcDialog({ itemId, kind, deposit }) {
  const [checks, setChecks] = useState({});
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState([]);
  const [damage, setDamage] = useState('');
  const [open, setOpen] = useState(false);
  const m = useAction(
    (result) =>
      api(`/admin/order-items/${itemId}/qc/${kind}`, {
        method: 'POST',
        body: {
          result: result === 'DISPUTE' ? 'FAIL' : result,
          notes: notes || undefined,
          checklist: checks,
          photoUploadIds: photos.map((p) => p.id),
          ...(kind === 'return'
            ? {
                damageFeePaise: Math.round(Number(damage || 0) * 100),
                dispute: result === 'DISPUTE',
              }
            : {}),
        },
      }),
    { invalidate: INV, success: 'QC recorded', onSuccess: () => setOpen(false) },
  );
  const submit = (r) => m.mutate(r);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">{kind === 'outbound' ? 'Run outbound QC' : 'Run return QC'}</Button>
      </DialogTrigger>
      <DialogContent
        title={kind === 'outbound' ? 'Outbound quality check' : 'Return quality check'}
        description="Record what you see. Photos are stored privately."
      >
        <ul className="space-y-1.5">
          {Object.entries(QC_CHECKS).map(([k, l]) => (
            <li key={k}>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-emerald"
                  checked={Boolean(checks[k])}
                  onChange={(e) => setChecks((c) => ({ ...c, [k]: e.target.checked }))}
                />{' '}
                {l}
              </label>
            </li>
          ))}
        </ul>
        <label htmlFor={`qc-n-${itemId}`} className="mt-3 block text-sm font-medium">
          Notes
        </label>
        <Textarea
          id={`qc-n-${itemId}`}
          className="mt-1"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {kind === 'return' ? (
          <div className="mt-3">
            <label htmlFor={`qc-d-${itemId}`} className="text-sm font-medium">
              Damage fee (₹, deducted from deposit
              {deposit ? ` of ${formatPaise(deposit.amountPaise)}` : ''})
            </label>
            <Input
              id={`qc-d-${itemId}`}
              inputMode="decimal"
              value={damage}
              onChange={(e) => setDamage(e.target.value.replace(/[^\d.]/g, ''))}
            />
          </div>
        ) : null}
        <div className="mt-3">
          <UploadInput purpose="QC_PHOTO" value={photos} onChange={setPhotos} max={8} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            className="bg-emerald-ink hover:bg-emerald-ink/90"
            disabled={m.isPending}
            onClick={() => submit('PASS')}
          >
            Pass
          </Button>
          <Button
            variant="outline"
            className="text-danger-ink"
            disabled={m.isPending || !notes}
            onClick={() => submit('FAIL')}
          >
            Fail
          </Button>
        </div>
        {kind === 'return' ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-2 w-full"
            disabled={m.isPending || !notes}
            onClick={() => submit('DISPUTE')}
          >
            Fail and open a dispute
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ReturnDecision({ itemId }) {
  const [note, setNote] = useState('');
  const m = useAction(
    (approve) =>
      api(`/admin/order-items/${itemId}/return/decide`, {
        method: 'POST',
        body: { approve, note: note || undefined },
      }),
    { invalidate: INV, success: 'Return decision saved' },
  );
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <Input
        aria-label="Note to customer"
        placeholder="Note to customer (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="h-8 max-w-xs"
      />
      <Button size="sm" onClick={() => m.mutate(true)} disabled={m.isPending}>
        Approve return
      </Button>
      <Button size="sm" variant="outline" onClick={() => m.mutate(false)} disabled={m.isPending}>
        Decline
      </Button>
    </div>
  );
}

function DisputeDialog({ itemId }) {
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  const m = useAction(
    (resolution) =>
      api(`/admin/order-items/${itemId}/dispute/resolve`, {
        method: 'POST',
        body: { resolution, note },
      }),
    { invalidate: INV, success: 'Dispute resolved', onSuccess: () => setOpen(false) },
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="text-danger-ink">
          Resolve dispute
        </Button>
      </DialogTrigger>
      <DialogContent title="Resolve dispute" description="Your note is kept in the audit log.">
        <Textarea
          aria-label="Resolution note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What was agreed and why"
        />
        <div className="mt-3 grid gap-2">
          <Button disabled={note.length < 3 || m.isPending} onClick={() => m.mutate('COMPLETE')}>
            Close as completed (apply deductions)
          </Button>
          <Button
            variant="outline"
            disabled={note.length < 3 || m.isPending}
            onClick={() => m.mutate('REFUND')}
          >
            Refund the customer
          </Button>
          <Button
            variant="ghost"
            disabled={note.length < 3 || m.isPending}
            onClick={() => m.mutate('REOPEN_QC')}
          >
            Reopen QC
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function QcPhotos({ itemId, count }) {
  const [enabled, setEnabled] = useState(false);
  const { data } = useQuery({
    queryKey: ['qc-photos', itemId],
    queryFn: () => api(`/admin/order-items/${itemId}/qc`),
    enabled,
  });
  return (
    <Dialog onOpenChange={(o) => o && setEnabled(true)}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          QC history ({count})
        </Button>
      </DialogTrigger>
      <DialogContent title="QC history" description="Photo links expire after a few minutes.">
        <ul className="space-y-3 text-sm">
          {(data ?? []).map((c) => (
            <li key={c.id} className="rounded-lg border border-line p-2">
              <p>
                <StatusBadge status={c.result === 'PASS' ? 'APPROVED' : 'REJECTED'} />{' '}
                {humanize(c.stage)} · {formatDateTime(c.createdAt)}
              </p>
              {c.notes ? <p className="mt-1 text-ink-muted">{c.notes}</p> : null}
              <div className="mt-1 flex flex-wrap gap-1">
                {(c.photos ?? c.photoUrls ?? []).map((u, n) => (
                  <a
                    key={n}
                    href={u.url ?? u}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand underline"
                  >
                    Photo {n + 1}
                  </a>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
