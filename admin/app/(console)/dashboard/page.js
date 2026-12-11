'use client';

import { WorkspaceLoading, WorkspaceError } from '@/components/admin/request-state';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatPaise, humanize } from '@/lib/format';
import { PageHeader } from '@/components/admin/page-header';
import { Stat } from '@/components/admin/stat';
import { DailyBars } from '@/components/admin/daily-bars';
import { StatusBadge } from '@/components/admin/status-badge';

const compactInr = (p) =>
  p >= 1e7 ? `₹${(p / 1e7).toFixed(1)}L` : p >= 1e5 ? `₹${(p / 1e5).toFixed(0)}k` : formatPaise(p);

export default function Dashboard() {
  const {
    data: d,
    isPending,
    refetch,
    error,
  } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api('/admin/dashboard'),
    refetchInterval: 60_000,
  });
  if (isPending) return <WorkspaceLoading label="the dashboard" />;
  if (error) return <WorkspaceError label="the dashboard" error={error} retry={refetch} />;

  const q = d.queues;
  return (
    <>
      <PageHeader title="Dashboard" description="Last 30 days and live work queues" />
      <section aria-label="Last 30 days" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders" value={d.last30Days.orders} href="/orders" />
        <Stat label="GMV (items)" value={formatPaise(d.last30Days.gmvPaise)} />
        <Stat label="Artist bookings" value={d.last30Days.bookings} href="/bookings" />
        <Stat label="Booking value" value={formatPaise(d.last30Days.bookingValuePaise)} />
      </section>
      <h2 className="mt-8 mb-3 font-serif text-xl text-brand-deep">Needs attention</h2>
      <section aria-label="Queues" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Products to review"
          value={q.productReviews}
          href="/products"
          tone={q.productReviews ? 'warn' : 'default'}
        />
        <Stat
          label="Vendors to approve"
          value={q.vendorApprovals}
          href="/vendors"
          tone={q.vendorApprovals ? 'warn' : 'default'}
        />
        <Stat
          label="Unassigned tasks"
          value={q.unassignedTasks}
          href="/tasks"
          tone={q.unassignedTasks ? 'warn' : 'default'}
        />
        <Stat
          label="COD deposits to reconcile"
          value={q.codDeposits}
          href="/cod"
          tone={q.codDeposits ? 'warn' : 'default'}
        />
        <Stat
          label="Deposit refunds due"
          value={q.depositRefunds}
          href="/deposits"
          tone={q.depositRefunds ? 'warn' : 'default'}
        />
        <Stat
          label="Disputes"
          value={q.disputes}
          href="/orders"
          tone={q.disputes ? 'danger' : 'default'}
        />
        <Stat
          label="Open risk flags"
          value={q.riskFlags}
          href="/risk"
          tone={q.riskFlags ? 'danger' : 'default'}
        />
        <Stat
          label="Open support tickets"
          value={q.openTickets}
          href="/support"
          tone={q.openTickets ? 'warn' : 'default'}
        />
      </section>
      <section className="mt-8 grid gap-4 lg:grid-cols-2" aria-label="Trends">
        <DailyBars title="Orders per day" data={d.daily} dataKey="orders" />
        <DailyBars title="GMV per day" data={d.daily} dataKey="gmvPaise" format={compactInr} />
      </section>
      <section className="mt-8 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-4">
          <h2 className="text-sm font-medium">Top products (30 days)</h2>
          <ol className="mt-2 divide-y divide-line text-sm">
            {d.topProducts.length ? (
              d.topProducts.map((t) => (
                <li key={t.id} className="flex justify-between gap-3 py-2">
                  <span className="truncate">{t.title}</span>
                  <span className="shrink-0 text-ink-muted">
                    {t.orders} · {formatPaise(t.revenuePaise)}
                  </span>
                </li>
              ))
            ) : (
              <li className="py-2 text-ink-muted">No orders yet.</li>
            )}
          </ol>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <h2 className="text-sm font-medium">Item pipeline</h2>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {Object.entries(d.itemStatus).map(([s, n]) => (
              <li key={s}>
                <Link href={`/orders?itemStatus=${s}`} className="inline-flex items-center gap-1.5">
                  <StatusBadge status={s} /> <span className="text-ink-muted">{n}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-ink-muted">
            COD cash with executives:{' '}
            <span className="font-medium text-ink">
              {formatPaise((d.codOutstanding ?? []).reduce((s, e) => s + e.inHandPaise, 0))}
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Vendors:{' '}
            {Object.entries(d.vendorStatus)
              .map(([k, v]) => `${humanize(k)} ${v}`)
              .join(' · ')}
          </p>
        </div>
      </section>
    </>
  );
}
