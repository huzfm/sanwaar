'use client';

import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { formatDateTime, formatPaise, MODE_LABEL } from '@/lib/format';

const COLUMNS = [
  {
    id: 'img',
    header: '',
    className: 'w-14',
    cell: (p) => (
      <div className="relative size-12 overflow-hidden rounded-md bg-muted">
        {p.images[0] ? (
          <Image src={p.images[0].url} alt="" fill sizes="48px" className="object-cover" />
        ) : null}
      </div>
    ),
  },
  {
    id: 'title',
    header: 'Product',
    cell: (p) => (
      <div>
        <p className="font-medium">{p.title}</p>
        <p className="text-xs text-ink-muted">
          {p.category?.name} · {MODE_LABEL[p.mode]}
        </p>
      </div>
    ),
  },
  {
    id: 'vendor',
    header: 'Vendor',
    cell: (p) => (
      <span className="text-ink-muted">
        {p.vendor?.businessName} <span className="text-xs">({p.vendor?.vendorCode})</span>
      </span>
    ),
  },
  {
    id: 'price',
    header: 'Price',
    cell: (p) => (
      <span className="whitespace-nowrap">
        {[
          p.salePricePaise != null && `Buy ${formatPaise(p.salePricePaise)}`,
          p.rentPricePaise != null && `Rent ${formatPaise(p.rentPricePaise)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
    ),
  },
  { id: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
  {
    id: 'submitted',
    header: 'Submitted',
    cell: (p) => (
      <span className="whitespace-nowrap text-ink-muted">{formatDateTime(p.submittedAt)}</span>
    ),
  },
];

export default function ProductsPage() {
  const router = useRouter();
  const vendorId = useSearchParams().get('vendorId') ?? undefined;
  const list = useList(
    'admin-products',
    '/admin/products',
    vendorId ? { vendorId } : { status: 'PENDING_REVIEW' },
  );
  return (
    <>
      <PageHeader
        title="Product approvals"
        description="Oldest submissions first. Approving makes a product visible to customers."
      />
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['PENDING_REVIEW', 'APPROVED', 'REJECTED', 'DRAFT', 'SUSPENDED', 'ARCHIVED']}
        />
        <SearchFilter
          label="Title"
          value={list.filters.q}
          onChange={(v) => list.setFilter('q', v)}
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
        onRowClick={(p) => router.push(`/products/${p.id}`)}
        empty="No products in this queue."
      />
    </>
  );
}
