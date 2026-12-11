'use client';

import { useRouter } from 'next/navigation';
import { useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { formatDate } from '@/lib/format';

const COLUMNS = [
  {
    id: 'name',
    header: 'Vendor',
    cell: (v) => (
      <div>
        <p className="font-medium">{v.businessName}</p>
        <p className="text-xs text-ink-muted">
          {v.vendorCode} · {v.contactName}
        </p>
      </div>
    ),
  },
  { id: 'city', header: 'City', cell: (v) => v.city?.name ?? '—' },
  { id: 'status', header: 'Status', cell: (v) => <StatusBadge status={v.status} /> },
  { id: 'kyc', header: 'KYC', cell: (v) => <StatusBadge status={v.kycStatus} /> },
  {
    id: 'products',
    header: 'Products',
    cell: (v) => v.productCount ?? '—',
    className: 'text-right',
  },
  {
    id: 'joined',
    header: 'Joined',
    cell: (v) => <span className="text-ink-muted">{formatDate(v.createdAt)}</span>,
  },
];

export default function VendorsPage() {
  const router = useRouter();
  const list = useList('admin-vendors', '/admin/vendors');
  return (
    <>
      <PageHeader
        title="Vendors"
        description="Approve partners, review KYC and manage commission. Vendor identity is never shown to customers."
      />
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED']}
        />
        <SearchFilter
          label="Name, code or email"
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
        onRowClick={(v) => router.push(`/vendors/${v.id}`)}
      />
    </>
  );
}
