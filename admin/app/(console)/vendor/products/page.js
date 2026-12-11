'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatPaise, MODE_LABEL } from '@/lib/format';
import { useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';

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
    id: 'price',
    header: 'Price',
    cell: (p) =>
      [
        p.salePricePaise != null && `Buy ${formatPaise(p.salePricePaise)}`,
        p.rentPricePaise != null && `Rent ${formatPaise(p.rentPricePaise)}`,
      ]
        .filter(Boolean)
        .join(' · '),
  },
  { id: 'units', header: 'Units', cell: (p) => p.inventoryCount },
  { id: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
];

export default function VendorProducts() {
  const router = useRouter();
  const list = useList('vendor-products', '/vendor/products');
  return (
    <>
      <PageHeader
        title="Your products"
        description="Drafts are private. Submit a product for review when photos, prices and sizes are complete."
      >
        <Button asChild size="sm">
          <Link href="/vendor/products/new">New product</Link>
        </Button>
      </PageHeader>
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'ARCHIVED', 'SUSPENDED']}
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
        onRowClick={(p) => router.push(`/vendor/products/${p.id}`)}
        empty="No products yet. List your first piece."
      />
    </>
  );
}
