'use client';

import { WorkspaceLoading, WorkspaceError } from '@/components/admin/request-state';

import Link from 'next/link';
import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime, formatPaise } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const KYC_LABELS = {
  pan: 'PAN',
  gstin: 'GSTIN',
  bankAccountName: 'Account name',
  bankAccountNumber: 'Account number',
  bankIfsc: 'IFSC',
  upiId: 'UPI',
};

export default function VendorDetail({ params }) {
  const { id } = use(params);
  const {
    data: v,
    isPending,
    refetch,
    error,
  } = useQuery({ queryKey: ['admin-vendor', id], queryFn: () => api(`/admin/vendors/${id}`) });
  const statement = useQuery({
    queryKey: ['admin-vendor-statement', id],
    queryFn: () => api(`/admin/vendors/${id}/statement`),
  });
  const [reason, setReason] = useState('');
  const [revealed, setRevealed] = useState(null);
  const inv = { invalidate: ['admin-vendor', 'admin-vendors', 'dashboard'] };
  const setStatus = useAction(
    (status) =>
      api(`/admin/vendors/${id}/status`, {
        method: 'POST',
        body: { status, reason: reason || undefined },
      }),
    { ...inv, success: 'Vendor status updated' },
  );
  const review = useAction(
    (decision) =>
      api(`/admin/vendors/${id}/kyc/review`, {
        method: 'POST',
        body: { decision, notes: reason || undefined },
      }),
    { ...inv, success: 'KYC decision saved' },
  );
  const reveal = useAction(() => api(`/admin/vendors/${id}/kyc/reveal`, { method: 'POST' }), {
    onSuccess: setRevealed,
  });
  const update = useAction((body) => api(`/admin/vendors/${id}`, { method: 'PATCH', body }), {
    ...inv,
    success: 'Saved',
  });
  const payout = useAction(() => api(`/admin/vendors/${id}/payouts`, { method: 'POST' }), {
    invalidate: ['admin-vendor-statement', 'admin-payouts'],
    success: 'Payout created',
  });

  if (isPending) return <WorkspaceLoading label="this vendor" />;
  if (error) return <WorkspaceError label="this vendor" error={error} retry={refetch} />;

  const kyc = revealed ?? v.kyc;

  return (
    <>
      <Link href="/vendors" className="text-sm text-brand hover:underline">
        ← Vendors
      </Link>
      <PageHeader
        title={v.businessName}
        description={`${v.vendorCode} · ${v.city?.name ?? ''} · joined ${formatDateTime(v.createdAt)}`}
      >
        <StatusBadge status={v.status} />
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <h2 className="font-medium">Contact</h2>
          <dl className="mt-2 grid grid-cols-2 gap-2">
            <div>
              <dt className="text-ink-muted">Name</dt>
              <dd>{v.contactName}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Phone</dt>
              <dd>{v.phone}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Email</dt>
              <dd>
                {v.email}{' '}
                {v.emailVerified === false ? (
                  <span className="text-xs text-danger-ink">(unverified)</span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Address</dt>
              <dd>
                {[v.address?.line1, v.address?.city, v.address?.pincode].filter(Boolean).join(', ')}
              </dd>
            </div>
          </dl>
          {v.statusReason ? (
            <p className="mt-2 text-ink-muted">Status note: {v.statusReason}</p>
          ) : null}
          <label htmlFor="reason" className="mt-4 block font-medium">
            Note (sent to the vendor with status/KYC decisions)
          </label>
          <Textarea
            id="reason"
            className="mt-1"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {v.status !== 'APPROVED' ? (
              <Button
                size="sm"
                className="bg-emerald-ink hover:bg-emerald-ink/90"
                onClick={() => setStatus.mutate('APPROVED')}
                disabled={setStatus.isPending}
              >
                Approve vendor
              </Button>
            ) : null}
            {v.status === 'PENDING' ? (
              <Button
                size="sm"
                variant="outline"
                className="text-danger-ink"
                onClick={() => setStatus.mutate('REJECTED')}
                disabled={!reason}
              >
                Reject
              </Button>
            ) : null}
            {v.status === 'APPROVED' ? (
              <Button
                size="sm"
                variant="outline"
                className="text-danger-ink"
                onClick={() => setStatus.mutate('SUSPENDED')}
                disabled={!reason}
              >
                Suspend
              </Button>
            ) : null}
          </div>
        </section>

        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 font-medium">
              <ShieldCheck className="size-4" aria-hidden /> KYC & bank
            </h2>
            <StatusBadge status={kyc.status} />
          </div>
          {kyc.status === 'NOT_SUBMITTED' ? (
            <p className="mt-2 text-ink-muted">Not submitted yet.</p>
          ) : (
            <>
              <dl className="mt-2 grid grid-cols-2 gap-2">
                {Object.entries(KYC_LABELS).map(([k, l]) => (
                  <div key={k}>
                    <dt className="text-ink-muted">{l}</dt>
                    <dd className="font-mono">{kyc[k] ?? '—'}</dd>
                  </div>
                ))}
              </dl>
              {revealed?.documents?.length ? (
                <ul className="mt-3 space-y-1">
                  {revealed.documents.map((d, i) => (
                    <li key={i}>
                      <a
                        className="text-brand underline"
                        href={d.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Document {i + 1} ({d.mimeType})
                      </a>{' '}
                      <span className="text-xs text-ink-muted">link expires in 5 minutes</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-ink-muted">{kyc.documents ?? 0} document(s) on file.</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {!revealed ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => reveal.mutate()}
                    disabled={reveal.isPending}
                  >
                    <Eye aria-hidden /> Reveal full details (audited)
                  </Button>
                ) : null}
                {kyc.status === 'SUBMITTED' ? (
                  <>
                    <Button
                      size="sm"
                      className="bg-emerald-ink hover:bg-emerald-ink/90"
                      onClick={() => review.mutate('VERIFY')}
                    >
                      Verify KYC
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-danger-ink"
                      disabled={!reason}
                      onClick={() => review.mutate('REJECT')}
                    >
                      Reject KYC
                    </Button>
                  </>
                ) : null}
              </div>
              {kyc.reviewNotes ? (
                <p className="mt-2 text-xs text-ink-muted">Review notes: {kyc.reviewNotes}</p>
              ) : null}
            </>
          )}
        </section>

        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <h2 className="font-medium">Commercials</h2>
          <form
            className="mt-2 grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              update.mutate({
                commissionBps: f.commission === '' ? null : Math.round(Number(f.commission) * 100),
                razorpayLinkedAccountId: f.acc || null,
              });
            }}
          >
            <div>
              <label htmlFor="commission" className="text-ink-muted">
                Commission % (blank = default)
              </label>
              <Input
                id="commission"
                name="commission"
                inputMode="decimal"
                defaultValue={v.commissionBps != null ? v.commissionBps / 100 : ''}
              />
            </div>
            <div>
              <label htmlFor="acc" className="text-ink-muted">
                Razorpay linked account
              </label>
              <Input
                id="acc"
                name="acc"
                placeholder="acc_…"
                defaultValue={v.razorpayLinkedAccountId ?? ''}
              />
            </div>
            <Button size="sm" type="submit" className="w-fit" disabled={update.isPending}>
              Save
            </Button>
          </form>
        </section>

        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Payable balance</h2>
            <span className="text-lg font-semibold">
              {formatPaise(statement.data?.totalPaise ?? 0, { exact: true })}
            </span>
          </div>
          <ul className="mt-2 max-h-48 divide-y divide-line overflow-y-auto">
            {statement.data?.lines?.map((l) => (
              <li key={l.itemId + l.kind} className="flex justify-between gap-2 py-1.5">
                <span className="truncate">
                  {l.orderNumber} · {l.title}{' '}
                  <span className="text-xs text-ink-muted">({l.kind})</span>
                </span>
                <span>{formatPaise(l.amountPaise, { exact: true })}</span>
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            className="mt-3"
            disabled={!statement.data?.totalPaise || payout.isPending}
            onClick={() => payout.mutate()}
          >
            Create payout
          </Button>
          <p className="mt-1 text-xs text-ink-muted">
            Only items past their return window and quality check are payable.
          </p>
        </section>
      </div>
      <p className="mt-5 text-sm">
        <Link className="text-brand hover:underline" href={`/products?vendorId=${v.id}`}>
          View this vendor&apos;s products →
        </Link>
      </p>
    </>
  );
}
