'use client';

import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate, formatPaise } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/site/empty-state';

export function InvoiceView({ id }) {
  const {
    data: inv,
    isPending,
    error,
  } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => api(`/orders/${id}/invoice`),
    retry: false,
  });
  if (isPending) return <div className="h-96 animate-pulse rounded-lg bg-blush" />;
  if (error) return <EmptyState title="Invoice not available">{error.message}</EmptyState>;
  const t = inv.totals;
  const p = (v) => formatPaise(v, { exact: true });
  return (
    <article className="rounded-lg border border-line bg-surface p-6 print:border-0 print:p-0">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-serif text-2xl text-brand-deep">Sanwaar</p>
          <p className="text-sm text-ink-muted">
            {inv.seller.name}
            {inv.seller.gstin ? ` · GSTIN ${inv.seller.gstin}` : ''}
          </p>
          {inv.seller.address ? (
            <p className="text-sm text-ink-muted">
              {typeof inv.seller.address === 'string'
                ? inv.seller.address
                : Object.values(inv.seller.address).join(', ')}
            </p>
          ) : null}
        </div>
        <Button variant="outline" size="sm" className="print:hidden" onClick={() => window.print()}>
          <Printer aria-hidden /> Print
        </Button>
      </div>
      <h1 className="mt-6 text-lg font-semibold">Tax invoice {inv.invoiceNumber}</h1>
      <p className="text-sm text-ink-muted">
        Issued {formatDate(inv.issuedAt)} · Place of supply: {t.placeOfSupply ?? '—'}
      </p>
      <p className="mt-3 text-sm">
        <span className="text-ink-muted">Billed to:</span> {inv.buyer.name},{' '}
        {[inv.buyer.address?.line1, inv.buyer.address?.city, inv.buyer.address?.pincode]
          .filter(Boolean)
          .join(', ')}
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-ink-muted">
              <th scope="col" className="py-2 pr-3 font-medium">
                Item
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                HSN
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Taxable
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                {t.intraState ? 'CGST + SGST' : 'IGST'}
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {inv.lines.map((l, i) => (
              <tr key={i} className="border-b border-line/60">
                <td className="py-2 pr-3">{l.description}</td>
                <td className="py-2 pr-3">{l.hsnCode ?? '—'}</td>
                <td className="py-2 pr-3 text-right">{p(l.taxableValuePaise)}</td>
                <td className="py-2 pr-3 text-right">
                  {p(l.cgstPaise + l.sgstPaise + l.igstPaise)}
                </td>
                <td className="py-2 text-right">{p(l.totalPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
        {t.deliveryFeePaise ? (
          <div className="flex justify-between">
            <dt>Delivery</dt>
            <dd>{p(t.deliveryFeePaise)}</dd>
          </div>
        ) : null}
        {t.refundableDepositPaise ? (
          <div className="flex justify-between">
            <dt>Refundable deposit (not taxable)</dt>
            <dd>{p(t.refundableDepositPaise)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-line pt-1 font-semibold">
          <dt>Grand total</dt>
          <dd>{p(t.grandTotalPaise)}</dd>
        </div>
      </dl>
    </article>
  );
}
