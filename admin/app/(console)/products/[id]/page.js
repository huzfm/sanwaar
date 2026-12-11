'use client';

import { WorkspaceLoading, WorkspaceError } from '@/components/admin/request-state';

import Image from 'next/image';
import Link from 'next/link';
import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDateTime, formatPaise, CONDITION_LABEL, MODE_LABEL } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export default function ProductReview({ params }) {
  const { id } = use(params);
  const {
    data: p,
    isPending,
    refetch,
    error,
  } = useQuery({ queryKey: ['admin-product', id], queryFn: () => api(`/admin/products/${id}`) });
  const { data: checklist = [] } = useQuery({
    queryKey: ['review-checklist'],
    queryFn: () => api('/admin/products/review-checklist'),
    staleTime: Infinity,
  });
  const [checks, setChecks] = useState({});
  const [reason, setReason] = useState('');
  const opts = { invalidate: ['admin-product', 'admin-products', 'dashboard'] };
  const decide = useAction(
    (decision) =>
      api(`/admin/products/${id}/decision`, {
        method: 'POST',
        body: { decision, reason: reason || undefined, checklist: checks },
      }),
    { ...opts, success: (_d, dec) => `Decision recorded: ${dec.toLowerCase().replace('_', ' ')}` },
  );
  const suspend = useAction(
    () =>
      api(`/admin/products/${id}/suspend`, {
        method: 'POST',
        body: { reason: reason || undefined },
      }),
    { ...opts, success: 'Product suspended' },
  );
  const unsuspend = useAction(() => api(`/admin/products/${id}/unsuspend`, { method: 'POST' }), {
    ...opts,
    success: 'Product restored',
  });

  if (isPending) return <WorkspaceLoading label="this product" />;
  if (error) return <WorkspaceError label="this product" error={error} retry={refetch} />;

  const allChecked = checklist.length > 0 && checklist.every((c) => checks[c.key]);

  return (
    <>
      <Link href="/products" className="text-sm text-brand hover:underline">
        ← Approval queue
      </Link>
      <PageHeader
        title={p.title}
        description={`${p.vendor?.businessName} (${p.vendor?.vendorCode}) · ${p.city?.name ?? ''}`}
      >
        <StatusBadge status={p.status} />
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {p.images.map((im) => (
              <li
                key={im.id}
                className="relative aspect-4/5 overflow-hidden rounded-lg border border-line bg-muted"
              >
                <a href={im.url} target="_blank" rel="noreferrer">
                  <Image
                    src={im.url}
                    alt=""
                    fill
                    sizes="(min-width:640px) 33vw, 50vw"
                    className="object-cover"
                  />
                </a>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl border border-line bg-surface p-4 text-sm sm:grid-cols-3">
            {[
              ['Category', p.category?.name],
              ['Mode', MODE_LABEL[p.mode]],
              ['Condition', CONDITION_LABEL[p.condition]],
              ['Colour', p.color],
              ['Fabric', p.fabric],
              ['Work', p.work],
              ['Sale price', p.salePricePaise != null ? formatPaise(p.salePricePaise) : '—'],
              [
                'Rent',
                p.rentPricePaise != null
                  ? `${formatPaise(p.rentPricePaise)} / ${p.rentPeriodDays} days`
                  : '—',
              ],
              [
                'Deposit',
                p.securityDepositPaise != null ? formatPaise(p.securityDepositPaise) : '—',
              ],
              ['Durations', p.rentalDurations?.join(', ') || '—'],
              ['Cleaning buffer', `${p.cleaningBufferDays} days`],
              ['HSN', p.hsnCode ?? '—'],
              ['Occasions', p.occasions?.join(', ')],
              ['Units', p.inventory.map((i) => i.size).join(', ') || 'none'],
              ['Submitted', formatDateTime(p.submittedAt)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-ink-muted">{k}</dt>
                <dd>{v || '—'}</dd>
              </div>
            ))}
          </dl>
          <div className="rounded-xl border border-line bg-surface p-4 text-sm">
            <h2 className="font-medium">Description</h2>
            <p className="mt-1 whitespace-pre-line text-ink">{p.description}</p>
            {p.alterationRules ? (
              <>
                <h3 className="mt-3 font-medium">Alterations</h3>
                <p className="text-ink-muted">{p.alterationRules}</p>
              </>
            ) : null}
          </div>
        </div>
        <aside className="h-fit space-y-4 rounded-xl border border-line bg-surface p-4 lg:sticky lg:top-20">
          <h2 className="font-medium">Review checklist</h2>
          <ul className="space-y-2">
            {checklist.map((c) => (
              <li key={c.key}>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-emerald"
                    checked={Boolean(checks[c.key])}
                    onChange={(e) => setChecks((s) => ({ ...s, [c.key]: e.target.checked }))}
                  />
                  {c.label}
                </label>
              </li>
            ))}
          </ul>
          <div>
            <label htmlFor="reason" className="text-sm font-medium">
              Note to vendor
            </label>
            <Textarea
              id="reason"
              className="mt-1"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Required when rejecting or requesting changes"
            />
          </div>
          {p.status === 'PENDING_REVIEW' ? (
            <div className="grid gap-2">
              <Button
                className="bg-emerald-ink hover:bg-emerald-ink/90"
                disabled={!allChecked || decide.isPending}
                onClick={() => decide.mutate('APPROVE')}
              >
                Approve
              </Button>
              <Button
                variant="outline"
                disabled={!reason || decide.isPending}
                onClick={() => decide.mutate('REQUEST_CHANGES')}
              >
                Request changes
              </Button>
              <Button
                variant="outline"
                className="text-danger-ink"
                disabled={!reason || decide.isPending}
                onClick={() => decide.mutate('REJECT')}
              >
                Reject
              </Button>
              {!allChecked ? (
                <p className="text-xs text-ink-muted">Tick every checklist item to approve.</p>
              ) : null}
            </div>
          ) : p.status === 'APPROVED' ? (
            <Button
              variant="outline"
              className="w-full text-danger-ink"
              disabled={suspend.isPending}
              onClick={() => suspend.mutate()}
            >
              Suspend listing
            </Button>
          ) : p.status === 'SUSPENDED' ? (
            <Button
              variant="outline"
              className="w-full"
              disabled={unsuspend.isPending}
              onClick={() => unsuspend.mutate()}
            >
              Restore listing
            </Button>
          ) : (
            <p className="text-sm text-ink-muted">
              {p.rejectionReason
                ? `Last note: ${p.rejectionReason}`
                : 'No action available in this state.'}
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
