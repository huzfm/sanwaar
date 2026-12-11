'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { API_URL } from '@/lib/api';
import { addDaysYmd, formatDateTime, formatPaise, todayYmd } from '@/lib/format';
import { useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { toast } from 'sonner';

const ITEM_STATUSES = [
  'CONFIRMED',
  'PICKED_FROM_VENDOR',
  'AT_HUB_QC',
  'QC_FAILED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'RETURN_REQUESTED',
  'RETURN_SCHEDULED',
  'PICKED_UP',
  'RETURN_QC',
  'DISPUTED',
  'COMPLETED',
  'REFUNDED',
  'CANCELLED',
];
const COLUMNS = [
  { id: 'no', header: 'Order', cell: (o) => <span className="font-medium">{o.orderNumber}</span> },
  {
    id: 'customer',
    header: 'Customer',
    cell: (o) => (
      <div>
        <p>{o.customer?.name ?? '—'}</p>
        <p className="text-xs text-ink-muted">{o.customer?.phone}</p>
      </div>
    ),
  },
  {
    id: 'items',
    header: 'Items',
    cell: (o) => (
      <ul className="space-y-0.5">
        {o.items.map((i) => (
          <li key={i.id} className="flex items-center gap-1.5">
            <span className="max-w-56 truncate">{i.title}</span>
            <span className="text-xs text-ink-muted">
              {i.mode === 'RENT' ? 'rent' : 'buy'}
            </span>{' '}
            <StatusBadge status={i.status} />
          </li>
        ))}
      </ul>
    ),
  },
  {
    id: 'pay',
    header: 'Payment',
    cell: (o) => (
      <div>
        <p>{formatPaise(o.totalPaise)}</p>
        <p className="text-xs text-ink-muted">
          {o.paymentMethod} · {o.paymentStatus.toLowerCase()}
        </p>
      </div>
    ),
  },
  { id: 'status', header: 'Status', cell: (o) => <StatusBadge status={o.status} /> },
  {
    id: 'placed',
    header: 'Placed',
    cell: (o) => (
      <span className="whitespace-nowrap text-ink-muted">
        {formatDateTime(o.placedAt ?? o.createdAt)}
      </span>
    ),
  },
];

export default function OrdersPage() {
  const router = useRouter();
  const itemStatus = useSearchParams().get('itemStatus') ?? undefined;
  const list = useList('admin-orders', '/admin/orders', { itemStatus });
  return (
    <>
      <PageHeader
        title="Orders & rentals"
        description="Every order item moves through hub QC before it reaches the customer."
      >
        <ExportCsv />
      </PageHeader>
      <FilterBar>
        <SelectFilter
          label="Order status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={[
            'PENDING_PAYMENT',
            'CONFIRMED',
            'IN_PROGRESS',
            'COMPLETED',
            'CANCELLED',
            'DISPUTED',
          ]}
          all="All placed"
        />
        <SelectFilter
          label="Item status"
          value={list.filters.itemStatus}
          onChange={(v) => list.setFilter('itemStatus', v)}
          options={ITEM_STATUSES}
        />
        <SearchFilter
          label="Order number or phone"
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
        onRowClick={(o) => router.push(`/orders/${o.id}`)}
      />
    </>
  );
}

function ExportCsv() {
  const [from, setFrom] = useState(addDaysYmd(todayYmd(), -30));
  const [to, setTo] = useState(todayYmd());
  async function download() {
    // Fetch with credentials (cookies) and save as a file; the export is audited server-side.
    try {
      const res = await fetch(`${API_URL}/api/v1/admin/exports/orders.csv?from=${from}&to=${to}`, {
        credentials: 'include',
      });
      if (!res.ok)
        throw new Error((await res.json().catch(() => null))?.error?.message ?? 'Export failed');
      const url = URL.createObjectURL(await res.blob());
      Object.assign(document.createElement('a'), {
        href: url,
        download: `orders-${from}-to-${to}.csv`,
      }).click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e.message);
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Download aria-hidden /> Export CSV
        </Button>
      </DialogTrigger>
      <DialogContent title="Export orders" description="Exports are logged in the audit trail.">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ex-from" className="text-sm">
              From
            </label>
            <Input
              id="ex-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ex-to" className="text-sm">
              To
            </label>
            <Input id="ex-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        <Button className="mt-4 w-full" onClick={download}>
          Download
        </Button>
      </DialogContent>
    </Dialog>
  );
}
