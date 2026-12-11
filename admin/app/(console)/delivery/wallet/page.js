'use client';

import { WorkspaceLoading, WorkspaceError } from '@/components/admin/request-state';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDateTime, formatPaise } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function Wallet() {
  const {
    data: w,
    isPending,
    refetch,
    error,
  } = useQuery({
    queryKey: ['wallet'],
    queryFn: () => api('/delivery/wallet'),
  });
  const [picked, setPicked] = useState(null);
  const [ref, setRef] = useState('');
  const selected = picked ?? new Set((w?.collections ?? []).map((c) => c.id));
  const total = (w?.collections ?? [])
    .filter((c) => selected.has(c.id))
    .reduce((s, c) => s + c.amountPaise, 0);
  const deposit = useAction(
    () =>
      api('/delivery/cod-deposits', {
        method: 'POST',
        body: { collectionIds: [...selected], reference: ref || undefined },
      }),
    {
      invalidate: ['wallet'],
      success: 'Handed in. The hub will confirm the amount.',
      onSuccess: () => {
        setPicked(null);
        setRef('');
      },
    },
  );
  if (isPending) return <WorkspaceLoading label="your wallet" />;
  if (error) return <WorkspaceError label="your wallet" error={error} retry={refetch} />;
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-2xl text-brand-deep">Cash wallet</h1>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted uppercase">In hand</p>
          <p className="mt-1 text-2xl font-semibold">{formatPaise(w.inHandPaise)}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted uppercase">Awaiting check</p>
          <p className="mt-1 text-2xl font-semibold">
            {formatPaise(w.awaitingReconciliationPaise)}
          </p>
        </div>
      </div>
      {w.collections.length ? (
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="font-medium">Hand in cash at the hub</h2>
          <ul className="mt-2 divide-y divide-line text-sm">
            {w.collections.map((c) => (
              <li key={c.id}>
                <label className="flex items-center gap-3 py-2.5">
                  <input
                    type="checkbox"
                    className="size-5 accent-brand"
                    checked={selected.has(c.id)}
                    onChange={(e) => {
                      const s = new Set(selected);
                      e.target.checked ? s.add(c.id) : s.delete(c.id);
                      setPicked(s);
                    }}
                  />
                  <span className="flex-1">
                    Order {c.orderNumber}
                    <span className="block text-xs text-ink-muted">
                      {formatDateTime(c.collectedAt)}
                    </span>
                  </span>
                  <span className="font-medium">{formatPaise(c.amountPaise)}</span>
                </label>
              </li>
            ))}
          </ul>
          <Input
            className="mt-2"
            aria-label="Receipt or UPI reference"
            placeholder="Receipt / UPI reference (optional)"
            value={ref}
            onChange={(e) => setRef(e.target.value)}
          />
          <Button
            size="lg"
            className="mt-3 h-12 w-full"
            disabled={!selected.size || deposit.isPending}
            onClick={() => deposit.mutate()}
          >
            Hand in {formatPaise(total)}
          </Button>
        </section>
      ) : (
        <p className="text-sm text-ink-muted">No cash to hand in.</p>
      )}
    </div>
  );
}
