'use client';

import { WorkspaceLoading, WorkspaceError } from '@/components/admin/request-state';

import Link from 'next/link';
import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigation, Phone } from 'lucide-react';
import { api } from '@/lib/api';
import { formatPaise, humanize } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { StatusBadge } from '@/components/admin/status-badge';
import { UploadInput } from '@/components/admin/upload-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const maps = (a) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([a.line1, a.line2, a.city, a.pincode].filter(Boolean).join(', '))}`;

export default function DeliveryTask({ params }) {
  const { id } = use(params);
  const {
    data: t,
    isPending,
    refetch,
    error,
  } = useQuery({ queryKey: ['my-task', id], queryFn: () => api(`/delivery/tasks/${id}`) });
  const [otp, setOtp] = useState('');
  const [cash, setCash] = useState('');
  const [proof, setProof] = useState([]);
  const [notes, setNotes] = useState('');
  const [failing, setFailing] = useState(false);
  const [reason, setReason] = useState('');
  const inv = { invalidate: ['my-task', 'my-tasks'] };
  const start = useAction(() => api(`/delivery/tasks/${id}/start`, { method: 'POST' }), {
    ...inv,
    success: 'Task started',
  });
  const complete = useAction(
    () =>
      api(`/delivery/tasks/${id}/complete`, {
        method: 'POST',
        body: {
          otp: otp || undefined,
          codCollectedPaise: t.codAmountPaise ? Math.round(Number(cash) * 100) : undefined,
          proofUploadIds: proof.map((p) => p.id),
          notes: notes || undefined,
        },
      }),
    { ...inv, success: 'Task completed' },
  );
  const fail = useAction(
    (customerRefused) =>
      api(`/delivery/tasks/${id}/fail`, { method: 'POST', body: { reason, customerRefused } }),
    { ...inv, success: 'Marked as failed. Ops will reschedule.' },
  );

  if (isPending) return <WorkspaceLoading label="this task" />;
  if (error) return <WorkspaceError label="this task" error={error} retry={refetch} />;

  const active = ['ASSIGNED', 'IN_PROGRESS'].includes(t.status);

  return (
    <div className="space-y-4 pb-24">
      <Link href="/delivery" className="text-sm text-brand">
        ← My tasks
      </Link>
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-serif text-2xl text-brand-deep">{humanize(t.type)}</h1>
        <StatusBadge status={t.status} />
      </div>
      <p className="text-sm text-ink-muted">Order {t.orderNumber}</p>
      <Addr label="Collect from" a={t.from} />
      <Addr label="Deliver to" a={t.to} />
      <section className="rounded-xl border border-line bg-surface p-4 text-sm">
        <p className="text-xs font-medium text-ink-muted uppercase">Items</p>
        <ul className="mt-1 space-y-1">
          {t.items.map((i) => (
            <li key={i.id}>
              {i.title} · size {i.size}
            </li>
          ))}
        </ul>
      </section>

      {t.status === 'ASSIGNED' ? (
        <Button
          size="lg"
          className="h-12 w-full text-base"
          onClick={() => start.mutate()}
          disabled={start.isPending}
        >
          Start task
        </Button>
      ) : null}

      {t.status === 'IN_PROGRESS' ? (
        <section className="space-y-3 rounded-xl border border-gold/50 bg-surface p-4">
          <h2 className="font-medium">Complete</h2>
          {t.codAmountPaise ? (
            <div>
              <label htmlFor="cash" className="text-sm font-medium">
                Cash collected (₹) · due {formatPaise(t.codAmountPaise)}
              </label>
              <Input
                id="cash"
                inputMode="decimal"
                className="h-12 text-lg"
                value={cash}
                onChange={(e) => setCash(e.target.value.replace(/[^\d.]/g, ''))}
              />
            </div>
          ) : null}
          {t.requiresOtp ? (
            <div>
              <label htmlFor="otp" className="text-sm font-medium">
                Customer&apos;s delivery code
              </label>
              <Input
                id="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="h-12 text-center text-xl tracking-[0.4em]"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              />
            </div>
          ) : null}
          <div>
            <p className="mb-1 text-sm font-medium">
              Proof photos{t.type === 'DELIVER_TO_CUSTOMER' ? ' (required)' : ''}
            </p>
            <UploadInput
              purpose="DELIVERY_PROOF"
              value={proof}
              onChange={setProof}
              max={5}
              accept="image/*"
              label="Photo"
            />
          </div>
          <Textarea
            aria-label="Notes"
            placeholder="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button
            size="lg"
            className="h-12 w-full bg-emerald-ink text-base hover:bg-emerald-ink/90"
            disabled={
              complete.isPending ||
              (t.requiresOtp && otp.length < 4) ||
              (t.codAmountPaise && !cash) ||
              (t.type === 'DELIVER_TO_CUSTOMER' && !proof.length)
            }
            onClick={() => complete.mutate()}
          >
            {complete.isPending ? 'Saving…' : 'Mark completed'}
          </Button>
        </section>
      ) : null}

      {active ? (
        failing ? (
          <section className="space-y-2 rounded-xl border border-danger/30 bg-surface p-4">
            <Textarea
              aria-label="What went wrong"
              placeholder="What went wrong? (customer not home, address wrong…)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                disabled={reason.length < 3 || fail.isPending}
                onClick={() => fail.mutate(false)}
              >
                Couldn&apos;t complete
              </Button>
              <Button
                variant="destructive"
                disabled={reason.length < 3 || fail.isPending}
                onClick={() => fail.mutate(true)}
              >
                Customer refused
              </Button>
            </div>
          </section>
        ) : (
          <Button
            variant="ghost"
            className="w-full text-danger-ink"
            onClick={() => setFailing(true)}
          >
            Report a problem
          </Button>
        )
      ) : null}
      {t.failureReason ? (
        <p className="rounded-xl bg-danger-tint p-3 text-sm text-danger-ink">
          Failed: {t.failureReason}
        </p>
      ) : null}
      {t.codCollected ? (
        <p className="text-sm text-ink-muted">
          Collected {formatPaise(t.codCollected.amountPaise)} · {humanize(t.codCollected.status)}
        </p>
      ) : null}
    </div>
  );
}

function Addr({ label, a }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 text-sm">
      <p className="text-xs font-medium text-ink-muted uppercase">{label}</p>
      <p className="mt-1 font-medium">{a?.name ?? a?.label ?? ''}</p>
      <p>{[a?.line1, a?.line2, a?.landmark, a?.city, a?.pincode].filter(Boolean).join(', ')}</p>
      <div className="mt-3 flex gap-2">
        {a?.phone ? (
          <Button asChild size="sm" variant="outline">
            <a href={`tel:${a.phone}`}>
              <Phone aria-hidden /> Call
            </a>
          </Button>
        ) : null}
        {a?.line1 ? (
          <Button asChild size="sm" variant="outline">
            <a href={maps(a)} target="_blank" rel="noreferrer">
              <Navigation aria-hidden /> Directions
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
