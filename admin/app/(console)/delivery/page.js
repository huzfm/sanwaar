'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Banknote, ChevronRight, ClipboardCheck, MapPin, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime, formatPaise, humanize } from '@/lib/format';
import { StatusBadge } from '@/components/admin/status-badge';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/site/empty-state';

/** Mobile-first task list for delivery executives. */
export default function DeliveryTasks() {
  const [scope, setScope] = useState('active');
  const { data, isPending, error, refetch, isFetching } = useQuery({
    queryKey: ['my-tasks', scope],
    queryFn: () => api(`/delivery/tasks?scope=${scope}`),
    refetchInterval: 60_000,
  });
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-serif text-2xl text-brand-deep">My tasks</h1>
        <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw aria-hidden className={cn(isFetching && 'animate-spin')} />
          {isFetching ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>
      <div
        role="group"
        aria-label="Task list"
        className="mb-4 grid grid-cols-2 rounded-lg bg-muted p-1"
      >
        {[
          ['active', 'To do'],
          ['done', 'Done'],
        ].map(([v, l]) => (
          <button
            key={v}
            type="button"
            aria-pressed={scope === v}
            onClick={() => setScope(v)}
            className={cn(
              'min-h-11 rounded-md text-sm transition-colors',
              scope === v ? 'bg-surface font-medium shadow-sm' : 'text-ink-muted',
            )}
          >
            {l}
          </button>
        ))}
      </div>
      {isPending ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Couldn't load your tasks"
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          }
        >
          {error.message}
        </EmptyState>
      ) : !data.length ? (
        <EmptyState
          icon={ClipboardCheck}
          title={scope === 'active' ? 'No tasks right now' : 'Nothing completed yet'}
        >
          {scope === 'active'
            ? 'New pickups and deliveries appear here as soon as they are assigned. This list refreshes every minute.'
            : 'Completed and failed tasks will be listed here.'}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {data.map((t) => (
            <li key={t.id}>
              <Link
                href={`/delivery/${t.id}`}
                className="block rounded-lg border border-line bg-surface p-4 transition-colors hover:border-gold active:bg-accent"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{humanize(t.type)}</p>
                  <StatusBadge status={t.status} />
                </div>
                <p className="mt-1 flex items-start gap-1.5 text-sm text-ink-muted">
                  <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {[t.to?.line1, t.to?.city, t.to?.pincode].filter(Boolean).join(', ')}
                </p>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-ink-muted">
                    {t.scheduledFor ? formatDateTime(t.scheduledFor) : `Order ${t.orderNumber}`}
                  </span>
                  <span className="flex items-center gap-2">
                    {t.codAmountPaise ? (
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Banknote className="size-4 text-emerald-ink" aria-hidden />
                        {formatPaise(t.codAmountPaise)}
                      </span>
                    ) : null}
                    <ChevronRight className="size-4 text-ink-muted" aria-hidden />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
