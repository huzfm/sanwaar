'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ShoppingBag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDate, formatPaise } from '@/lib/format';
import { useCart } from '@/hooks/use-session';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/site/empty-state';

export function CartView() {
  const qc = useQueryClient();
  const { data: cart, isPending, isError, refetch } = useCart();
  const remove = useMutation({
    mutationFn: (id) => api(`/cart/items/${id}`, { method: 'DELETE' }),
    onSuccess: (c) => qc.setQueryData(['cart'], c),
    onError: (e) => toast.error(e.message),
  });

  if (isPending)
    return (
      <div
        className="mt-6 h-48 animate-pulse rounded-lg bg-blush"
        role="status"
        aria-label="Loading bag"
      />
    );
  if (isError)
    return (
      <EmptyState
        className="mt-6"
        title="We couldn't load your bag"
        action={<Button onClick={() => refetch()}>Try again</Button>}
      />
    );
  if (!cart?.items?.length)
    return (
      <EmptyState
        className="mt-6"
        icon={ShoppingBag}
        title="Your bag is empty"
        action={
          <Button asChild>
            <Link href="/shop">Start exploring</Link>
          </Button>
        }
      >
        Pieces you add to rent or buy will show up here.
      </EmptyState>
    );

  const blocked = cart.items.some((i) => !i.available);
  return (
    <div className="mt-6 grid gap-6 md:grid-cols-[1fr_300px]">
      <ul className="space-y-3">
        {cart.items.map((i) => (
          <li key={i.id} className="flex gap-4 border-b border-line py-4">
            <Link
              href={`/p/${i.product.slug}`}
              className="relative aspect-4/5 w-24 shrink-0 overflow-hidden rounded-lg bg-blush"
            >
              {i.product.imageUrl ? (
                <Image src={i.product.imageUrl} alt="" fill sizes="96px" className="object-cover" />
              ) : null}
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/p/${i.product.slug}`} className="font-medium hover:text-brand-deep">
                  {i.product.title}
                </Link>
                <button
                  onClick={() => remove.mutate(i.id)}
                  className="rounded-md p-1 text-ink-muted hover:bg-blush hover:text-danger-ink"
                  aria-label={`Remove ${i.product.title}`}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge variant={i.mode === 'RENT' ? 'progress' : 'info'}>
                  {i.mode === 'RENT' ? 'Rent' : 'Buy'}
                </Badge>
                <Badge variant="outline">Size {i.size}</Badge>
              </div>
              {i.mode === 'RENT' ? (
                <p className="mt-1 text-sm text-ink-muted">
                  {formatDate(i.rentStart)} · {i.rentDays} days
                </p>
              ) : null}
              <p className="mt-1 text-sm">
                <span className="font-semibold">{formatPaise(i.pricePaise)}</span>
                {i.depositPaise ? (
                  <span className="text-ink-muted"> + {formatPaise(i.depositPaise)} deposit</span>
                ) : null}
              </p>
              {!i.available ? (
                <p className="mt-1 flex items-center gap-1 text-sm text-danger-ink" role="alert">
                  <AlertTriangle className="size-4" aria-hidden />{' '}
                  {i.issue ?? 'No longer available. Remove it to continue.'}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <aside className="h-fit border-t-2 border-brand bg-blush/50 p-5" aria-label="Summary">
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt>Items</dt>
            <dd>{formatPaise(cart.totals.itemsSubtotalPaise)}</dd>
          </div>
          {cart.totals.depositPaise ? (
            <div className="flex justify-between">
              <dt>Refundable deposits</dt>
              <dd>{formatPaise(cart.totals.depositPaise)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-line pt-2 font-semibold">
            <dt>Estimated total</dt>
            <dd>{formatPaise(cart.totals.itemsSubtotalPaise + cart.totals.depositPaise)}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-ink-muted">Delivery and taxes are confirmed at checkout.</p>
        <Button asChild size="lg" className="mt-4 w-full" disabled={blocked}>
          {blocked ? (
            <span aria-disabled>Remove unavailable items</span>
          ) : (
            <Link href="/checkout">Checkout</Link>
          )}
        </Button>
      </aside>
    </div>
  );
}
