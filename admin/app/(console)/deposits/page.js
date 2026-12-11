'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { formatDate, formatPaise, humanize } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const COLUMNS = [
  {
    id: 'item',
    header: 'Rental',
    cell: (d) => (
      <div>
        <p className="font-medium">{d.orderItem?.titleSnapshot}</p>
        <p className="text-xs text-ink-muted">
          Order {d.order?.orderNumber} · ends {formatDate(d.orderItem?.rentEnd)}
        </p>
      </div>
    ),
  },
  { id: 'amount', header: 'Deposit', cell: (d) => formatPaise(d.amountPaise) },
  { id: 'method', header: 'Held via', cell: (d) => d.collectionMethod },
  {
    id: 'deducted',
    header: 'Deducted',
    cell: (d) =>
      d.deductedPaise
        ? `${formatPaise(d.deductedPaise)}${d.deductionReason ? ` · ${d.deductionReason}` : ''}`
        : '—',
  },
  {
    id: 'refunded',
    header: 'Refunded',
    cell: (d) => (d.refundedPaise ? formatPaise(d.refundedPaise) : '—'),
  },
  { id: 'status', header: 'Status', cell: (d) => <StatusBadge status={d.status} /> },
];

export default function DepositsPage() {
  const list = useList('admin-deposits', '/admin/deposits', { status: 'REFUND_PENDING' });
  const [sel, setSel] = useState(null);
  return (
    <>
      <PageHeader
        title="Deposits"
        description="Refundable rental deposits. Refunds settle automatically after return QC; cash deposits need a manual UPI or bank refund."
      />
      <FilterBar>
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={[
            'PENDING',
            'HELD',
            'REFUND_PENDING',
            'REFUNDED',
            'PARTIALLY_REFUNDED',
            'FORFEITED',
          ]}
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
        onRowClick={setSel}
      />
      {sel ? <DepositDialog d={sel} onClose={() => setSel(null)} /> : null}
    </>
  );
}

function DepositDialog({ d, onClose }) {
  const [ref, setRef] = useState('');
  const [late, setLate] = useState(String(d.lateFeePaise / 100));
  const [damage, setDamage] = useState(String(d.damageFeePaise / 100));
  const [reason, setReason] = useState('');
  const inv = ['admin-deposits', 'dashboard'];
  const refund = useAction(
    () =>
      api(`/admin/deposits/${d.id}/manual-refund`, { method: 'POST', body: { reference: ref } }),
    { invalidate: inv, success: 'Refund recorded', onSuccess: onClose },
  );
  const override = useAction(
    () =>
      api(`/admin/deposits/${d.id}/override`, {
        method: 'POST',
        body: {
          lateFeePaise: Math.round(Number(late || 0) * 100),
          damageFeePaise: Math.round(Number(damage || 0) * 100),
          reason,
        },
      }),
    { invalidate: inv, success: 'Deductions updated', onSuccess: onClose },
  );
  const editable = ['REFUND_PENDING', 'FORFEITED'].includes(d.status);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={d.orderItem?.titleSnapshot ?? 'Deposit'}
        description={`${formatPaise(d.amountPaise)} · ${humanize(d.status)} · late ${formatPaise(d.lateFeePaise)} · damage ${formatPaise(d.damageFeePaise)}`}
      >
        {editable ? (
          <div className="space-y-5 text-sm">
            <section className="space-y-2">
              <h3 className="font-medium">Adjust deductions</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="late" className="text-ink-muted">
                    Late fee (₹)
                  </label>
                  <Input
                    id="late"
                    inputMode="decimal"
                    value={late}
                    onChange={(e) => setLate(e.target.value.replace(/[^\d.]/g, ''))}
                  />
                </div>
                <div>
                  <label htmlFor="dmg" className="text-ink-muted">
                    Damage fee (₹)
                  </label>
                  <Input
                    id="dmg"
                    inputMode="decimal"
                    value={damage}
                    onChange={(e) => setDamage(e.target.value.replace(/[^\d.]/g, ''))}
                  />
                </div>
              </div>
              <Textarea
                aria-label="Reason"
                placeholder="Reason (shown to the customer and audited)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={reason.length < 5 || override.isPending}
                onClick={() => override.mutate()}
              >
                Save deductions
              </Button>
            </section>
            {d.collectionMethod === 'COD' && d.status === 'REFUND_PENDING' ? (
              <section className="space-y-2 border-t border-line pt-4">
                <h3 className="font-medium">Record manual refund</h3>
                <p className="text-ink-muted">
                  Pay the customer by UPI/bank, then enter the transaction reference.
                </p>
                <Input
                  aria-label="Reference"
                  placeholder="UTR / transaction ID"
                  value={ref}
                  onChange={(e) => setRef(e.target.value)}
                />
                <Button
                  size="sm"
                  disabled={ref.length < 3 || refund.isPending}
                  onClick={() => refund.mutate()}
                >
                  Mark refunded
                </Button>
              </section>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">No actions for this deposit right now.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
