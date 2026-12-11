'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/format';
import { WorkspaceError, WorkspaceLoading } from '@/components/admin/request-state';
import { PageHeader } from '@/components/admin/page-header';
import { Stat } from '@/components/admin/stat';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';

export default function VendorHome() {
  const profile = useQuery({ queryKey: ['vendor-profile'], queryFn: () => api('/vendor/profile') });
  const products = useQuery({
    queryKey: ['vendor-products', { limit: 100 }],
    queryFn: () => api('/vendor/products?limit=100'),
  });
  const statement = useQuery({
    queryKey: ['vendor-statement'],
    queryFn: () => api('/vendor/statement'),
  });
  const failed = [profile, products, statement].find((query) => query.isError);
  if (failed)
    return <WorkspaceError label="your overview" error={failed.error} retry={failed.refetch} />;
  if ([profile, products, statement].some((query) => query.isPending))
    return <WorkspaceLoading label="your overview" />;
  const p = profile.data;
  const count = (s) => (products.data ?? []).filter((x) => x.status === s).length;
  return (
    <>
      <PageHeader
        title={p ? `Welcome, ${p.contactName}` : 'Welcome'}
        description={p ? `${p.businessName} · ${p.vendorCode}` : ''}
      >
        <Button asChild size="sm">
          <Link href="/vendor/products/new">List a new piece</Link>
        </Button>
      </PageHeader>
      {p && (p.status !== 'APPROVED' || p.kycStatus !== 'VERIFIED') ? (
        <div className="mb-5 flex gap-3 rounded-xl border border-marigold/60 bg-marigold-tint p-4 text-sm">
          <AlertTriangle className="size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">
              Account: <StatusBadge status={p.status} /> · KYC: <StatusBadge status={p.kycStatus} />
            </p>
            <p className="mt-1">
              {p.status === 'PENDING'
                ? 'Our team is reviewing your application.'
                : (p.statusReason ?? '')}{' '}
              {p.kycStatus !== 'VERIFIED' ? (
                <>
                  Complete{' '}
                  <Link href="/vendor/profile" className="underline">
                    KYC and bank details
                  </Link>{' '}
                  to receive payouts.
                </>
              ) : null}
            </p>
            {p.kycNotes ? (
              <p className="mt-1 text-ink-muted">Note from Sanwaar: {p.kycNotes}</p>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Live products" value={count('APPROVED')} href="/vendor/products" />
        <Stat
          label="In review"
          value={count('PENDING_REVIEW')}
          href="/vendor/products"
          tone={count('PENDING_REVIEW') ? 'warn' : 'default'}
        />
        <Stat
          label="Need changes"
          value={count('REJECTED') + count('DRAFT')}
          href="/vendor/products"
        />
        <Stat
          label="Payable to you"
          value={formatPaise(statement.data?.totalPaise ?? 0)}
          href="/vendor/payouts"
          hint="Released after delivery, return window and QC"
        />
      </div>
      <p className="mt-6 text-sm text-ink-muted">
        Customers buy from Sanwaar: they never see your business name, and you see only their first
        name and city. Sanwaar handles pickup from you, quality checks, delivery and returns.
      </p>
    </>
  );
}
