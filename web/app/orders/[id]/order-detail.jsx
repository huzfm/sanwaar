'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Clock, FileText, RotateCcw, Star } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { textLink } from '@/lib/utils';
import { payIntent } from '@/lib/pay';
import { formatDate, formatDateTime, formatPaise, humanize, statusVariant } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { EmptyState } from '@/components/site/empty-state';
import { ReviewForm } from '@/components/orders/review-form';

const TRACK = ['CONFIRMED', 'PICKED_FROM_VENDOR', 'AT_HUB_QC', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export function OrderDetail({ id }) {
  const qc = useQueryClient();
  const {
    data: o,
    isPending,
    isError,
  } = useQuery({ queryKey: ['order', id], queryFn: () => api(`/orders/${id}`) });
  const refresh = (data) => {
    if (data?.id) qc.setQueryData(['order', id], data);
    else qc.invalidateQueries({ queryKey: ['order', id] });
    qc.invalidateQueries({ queryKey: ['orders'] });
  };

  const pay = useMutation({
    mutationFn: async () => {
      const intent = await api(`/orders/${id}/pay`, { method: 'POST' });
      return payIntent(intent, { description: `Order ${o.orderNumber}` });
    },
    onSuccess: (r) => {
      if (r === 'paid') toast.success('Payment received');
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const cancel = useMutation({
    mutationFn: () => api(`/orders/${id}/cancel`, { method: 'POST', body: {} }),
    onSuccess: (d) => {
      toast.success('Order cancelled. Any payment will be refunded to the original method.');
      refresh(d);
    },
    onError: (e) => toast.error(e.message),
  });

  if (isPending)
    return (
      <div
        className="h-64 animate-pulse rounded-lg bg-blush"
        role="status"
        aria-label="Loading order"
      />
    );
  if (isError || !o)
    return (
      <EmptyState
        title="Order not found"
        action={
          <Button asChild>
            <Link href="/orders">All orders</Link>
          </Button>
        }
      />
    );

  const cancellable =
    o.items
      .filter((i) => i.status !== 'CANCELLED')
      .every((i) => ['PENDING_PAYMENT', 'CONFIRMED'].includes(i.status)) &&
    o.status !== 'CANCELLED';
  const delivered = o.items.some((i) => i.deliveredAt);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/orders" className="text-sm text-brand hover:underline">
            ← All orders
          </Link>
          <h1 className="mt-1 font-serif text-3xl text-brand-deep">Order {o.orderNumber}</h1>
          <p className="text-sm text-ink-muted">
            Placed {formatDateTime(o.placedAt ?? o.createdAt)} ·{' '}
            {o.paymentMethod === 'COD' ? 'Cash on delivery' : 'Paid online'}
          </p>
        </div>
        <Badge variant={statusVariant(o.status)} className="text-sm">
          {humanize(o.status)}
        </Badge>
      </div>

      {o.status === 'PENDING_PAYMENT' ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-marigold/60 bg-marigold-tint p-4">
          <Clock className="size-5" aria-hidden />
          <p className="flex-1 text-sm">
            Complete payment by <strong>{formatDateTime(o.holdExpiresAt)}</strong> to keep your
            dates and sizes.
          </p>
          <Button onClick={() => pay.mutate()} disabled={pay.isPending}>
            {pay.isPending ? 'Opening…' : `Pay ${formatPaise(o.onlinePayablePaise - o.paidPaise)}`}
          </Button>
        </div>
      ) : null}

      <ul className="mt-6 space-y-4">
        {o.items.map((i) => (
          <li key={i.id} className="rounded-lg border border-line bg-surface p-4">
            <div className="flex gap-4">
              <div className="relative aspect-4/5 w-20 shrink-0 overflow-hidden rounded-lg bg-blush">
                {i.imageUrl ? (
                  <Image src={i.imageUrl} alt="" fill sizes="80px" className="object-cover" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  {i.productSlug ? (
                    <Link
                      href={`/p/${i.productSlug}`}
                      className="font-medium hover:text-brand-deep"
                    >
                      {i.title}
                    </Link>
                  ) : (
                    <p className="font-medium">{i.title}</p>
                  )}
                  <Badge variant={statusVariant(i.status)}>{i.statusLabel}</Badge>
                </div>
                <p className="mt-1 text-sm text-ink-muted">
                  {i.mode === 'RENT'
                    ? `Rent · ${formatDate(i.rentStart)} – ${formatDate(i.rentEnd)}`
                    : 'Buy'}{' '}
                  · Size {i.size}
                </p>
                <p className="mt-1 text-sm">
                  {formatPaise(i.unitPricePaise)}
                  {i.depositPaise ? ` + ${formatPaise(i.depositPaise)} deposit` : ''}
                </p>
                {i.deposit ? <DepositLine item={i} orderId={o.id} /> : null}
              </div>
            </div>
            {!['CANCELLED', 'PENDING_PAYMENT'].includes(i.status) ? (
              <Tracker status={i.status} />
            ) : null}
            <ItemActions item={i} orderId={o.id} onChange={refresh} />
          </li>
        ))}
      </ul>

      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <section
          className="rounded-lg border border-line bg-surface p-4 text-sm"
          aria-labelledby="ship-h"
        >
          <h2 id="ship-h" className="font-medium">
            Delivery address
          </h2>
          <p className="mt-1 text-ink-muted">
            {o.shippingAddress.name}
            <br />
            {[o.shippingAddress.line1, o.shippingAddress.line2, o.shippingAddress.landmark]
              .filter(Boolean)
              .join(', ')}
            <br />
            {o.shippingAddress.city} {o.shippingAddress.pincode}
          </p>
        </section>
        <section
          className="rounded-lg border border-line bg-surface p-4 text-sm"
          aria-labelledby="pay-h"
        >
          <h2 id="pay-h" className="font-medium">
            Payment summary
          </h2>
          <dl className="mt-2 space-y-1">
            <Row k="Items" v={o.itemsSubtotalPaise} />
            {o.deliveryFeePaise ? <Row k="Delivery" v={o.deliveryFeePaise} /> : null}
            {o.depositPaise ? <Row k="Refundable deposits" v={o.depositPaise} /> : null}
            <Row k="Total" v={o.totalPaise} bold />
            {o.paidPaise ? <Row k="Paid" v={o.paidPaise} /> : null}
            {o.codPayablePaise ? <Row k="Due on delivery (cash)" v={o.codPayablePaise} /> : null}
            {o.refundedPaise ? <Row k="Refunded" v={o.refundedPaise} /> : null}
          </dl>
        </section>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        {delivered ? (
          <Button variant="outline" asChild>
            <Link href={`/orders/${o.id}/invoice`}>
              <FileText aria-hidden /> Invoice
            </Link>
          </Button>
        ) : null}
        {cancellable ? (
          <Button
            variant="outline"
            className="text-danger-ink"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate()}
          >
            {cancel.isPending ? 'Cancelling…' : 'Cancel order'}
          </Button>
        ) : null}
        <Link className={textLink} href={`/support?order=${o.id}`}>
          Get help with this order <ArrowRight aria-hidden />
        </Link>
      </div>
    </div>
  );
}

function Row({ k, v, bold }) {
  return (
    <div
      className={`flex justify-between ${bold ? 'border-t border-line pt-1 font-semibold' : ''}`}
    >
      <dt>{k}</dt>
      <dd>{formatPaise(v, { exact: true })}</dd>
    </div>
  );
}

function Tracker({ status }) {
  const idx = TRACK.indexOf(status === 'QC_FAILED' ? 'AT_HUB_QC' : status);
  if (idx < 0) return null;
  const labels = ['Confirmed', 'Preparing', 'Quality check', 'On the way', 'Delivered'];
  return (
    <ol className="mt-4 grid gap-2 sm:grid-cols-5 sm:gap-1" aria-label="Delivery progress">
      {labels.map((l, n) => (
        <li key={l} className="flex items-center gap-2 sm:block sm:text-center">
          <div
            className={`h-2 w-2 rounded-full sm:h-1.5 sm:w-full ${n <= idx ? 'bg-emerald' : 'bg-line'}`}
          />
          <span
            className={`block text-xs sm:mt-1 ${n <= idx ? 'text-emerald-ink' : 'text-ink-muted'}`}
            aria-current={n === idx ? 'step' : undefined}
          >
            {l}
            {n === idx && <strong className="ml-1 text-ink">· Current</strong>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function DepositLine({ item }) {
  const d = item.deposit;
  return (
    <p className="mt-1 text-xs text-ink-muted">
      Deposit: {humanize(d.status)}
      {d.deductedPaise
        ? ` · ${formatPaise(d.deductedPaise)} deducted${d.deductionReason ? ` (${d.deductionReason})` : ''}`
        : ''}
      {d.refundedPaise ? ` · ${formatPaise(d.refundedPaise)} refunded` : ''}
    </p>
  );
}

function ItemActions({ item, orderId, onChange }) {
  const [reason, setReason] = useState('');
  const [upi, setUpi] = useState('');
  const ret = useMutation({
    mutationFn: () =>
      api(`/orders/${orderId}/items/${item.id}/return`, { method: 'POST', body: { reason } }),
    onSuccess: (d) => {
      toast.success('Return requested. We will schedule a pickup.');
      onChange(d);
    },
    onError: (e) => toast.error(e.details?.[0]?.message ?? e.message),
  });
  const saveUpi = useMutation({
    mutationFn: () =>
      api(`/orders/${orderId}/items/${item.id}/deposit-refund-upi`, {
        method: 'POST',
        body: { upiId: upi },
      }),
    onSuccess: () => toast.success('UPI ID saved for your deposit refund'),
    onError: (e) => toast.error(e.details?.[0]?.message ?? e.message),
  });

  const canReturn =
    item.mode === 'BUY' &&
    item.status === 'DELIVERED' &&
    item.returnWindowEndsAt &&
    new Date(item.returnWindowEndsAt) > new Date();
  const needsUpi =
    item.deposit?.collectionMethod === 'COD' &&
    ['PENDING', 'HELD', 'REFUND_PENDING'].includes(item.deposit.status);
  const canReview = ['DELIVERED', 'COMPLETED'].includes(item.status);
  if (!canReturn && !needsUpi && !canReview) return null;

  return (
    <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
      {canReturn ? (
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline">
              <RotateCcw aria-hidden /> Return
            </Button>
          </DialogTrigger>
          <DialogContent
            title="Request a return"
            description={`Returns are open until ${formatDate(item.returnWindowEndsAt)}.`}
          >
            <label htmlFor={`r-${item.id}`} className="text-sm font-medium">
              Why are you returning it?
            </label>
            <Textarea
              id={`r-${item.id}`}
              className="mt-1.5"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={5}
              maxLength={500}
            />
            <Button
              className="mt-3 w-full"
              disabled={reason.trim().length < 5 || ret.isPending}
              onClick={() => ret.mutate()}
            >
              Submit request
            </Button>
          </DialogContent>
        </Dialog>
      ) : null}
      {needsUpi ? (
        <form
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveUpi.mutate();
          }}
        >
          <label htmlFor={`upi-${item.id}`} className="sr-only">
            UPI ID for deposit refund
          </label>
          <Input
            id={`upi-${item.id}`}
            placeholder="UPI ID for deposit refund (name@bank)"
            value={upi}
            onChange={(e) => setUpi(e.target.value)}
            className="h-8 bg-surface"
          />
          <Button size="sm" type="submit" disabled={!upi || saveUpi.isPending}>
            Save
          </Button>
        </form>
      ) : null}
      {canReview ? (
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline">
              <Star aria-hidden /> Review
            </Button>
          </DialogTrigger>
          <DialogContent title={`Review ${item.title}`}>
            <ReviewForm target={{ orderItemId: item.id }} />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
