'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, CreditCard, MapPin, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api, newIdempotencyKey } from '@/lib/api';
import { payIntent } from '@/lib/pay';
import { formatPaise } from '@/lib/format';
import { useCart, useMe } from '@/hooks/use-session';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { AddressForm } from '@/components/account/address-form';
import { EmptyState } from '@/components/site/empty-state';
import { cn } from '@/lib/utils';

export function CheckoutView() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: cart, isPending: cartLoading, isError: cartError, refetch: retryCart } = useCart();
  const {
    data: addresses = [],
    isPending: addrLoading,
    isError: addrError,
    refetch: retryAddresses,
  } = useQuery({
    queryKey: ['addresses'],
    queryFn: () => api('/addresses'),
  });
  const [addressId, setAddressId] = useState(null);
  const [method, setMethod] = useState('ONLINE');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  // One key per checkout attempt: a double-click or retry can never create two orders.
  const idemKey = useRef(null); // created lazily on first submit (not during render)

  const selected = addressId ?? addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? null;

  async function placeOrder() {
    setBusy(true);
    setError('');
    try {
      const { order, payment } = await api('/orders', {
        method: 'POST',
        body: { addressId: selected, paymentMethod: method },
        headers: { 'Idempotency-Key': (idemKey.current ??= newIdempotencyKey()) },
      });
      qc.invalidateQueries({ queryKey: ['cart'] });
      if (payment) {
        const result = await payIntent(payment, {
          description: `Order ${order.orderNumber}`,
          prefill: {
            name: me?.firstName,
            contact: me?.phone ?? undefined,
            email: me?.email ?? undefined,
          },
        });
        if (result === 'dismissed')
          toast.message(
            'Payment not completed. You can pay from your order page before the hold expires.',
          );
        else toast.success('Payment received. Your order is confirmed.');
      } else {
        toast.success('Order placed. Pay in cash on delivery.');
      }
      router.replace(`/orders/${order.id}`);
    } catch (e) {
      idemKey.current = newIdempotencyKey();
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (cartError || addrError)
    return (
      <EmptyState
        className="mt-6"
        title={cartError ? 'Your bag could not load' : 'Your addresses could not load'}
        action={
          <Button
            onClick={() => {
              if (cartError) retryCart();
              if (addrError) retryAddresses();
            }}
          >
            Try again
          </Button>
        }
      >
        Check your connection and try again to continue checkout.
      </EmptyState>
    );
  if (cartLoading || addrLoading)
    return (
      <div
        className="mt-6 h-64 animate-pulse rounded-lg bg-blush"
        role="status"
        aria-label="Loading"
      />
    );
  if (!cart?.items?.length)
    return (
      <EmptyState
        className="mt-6"
        title="Your bag is empty"
        action={
          <Button asChild>
            <Link href="/shop">Shop now</Link>
          </Button>
        }
      />
    );

  const total = cart.totals.itemsSubtotalPaise + cart.totals.depositPaise;

  return (
    <div className="mt-6 grid gap-6 md:grid-cols-[1fr_300px]">
      <div className="space-y-6">
        <section aria-labelledby="addr-h">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="addr-h" className="font-serif text-xl text-brand-deep">
              Deliver to
            </h2>
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <Plus aria-hidden /> New address
                </Button>
              </DialogTrigger>
              <DialogContent title="Add an address">
                <AddressForm
                  onSaved={(a) => {
                    setAddressId(a.id);
                    setAddOpen(false);
                  }}
                />
              </DialogContent>
            </Dialog>
          </div>
          {addresses.length ? (
            <div role="radiogroup" aria-labelledby="addr-h" className="grid gap-3 sm:grid-cols-2">
              {addresses.map((a) => (
                <button
                  key={a.id}
                  role="radio"
                  aria-checked={selected === a.id}
                  onClick={() => setAddressId(a.id)}
                  className={cn(
                    'rounded-lg border bg-surface p-4 text-left text-sm',
                    selected === a.id
                      ? 'border-brand ring-2 ring-brand/30'
                      : 'border-line hover:border-gold',
                  )}
                >
                  <p className="flex items-center gap-1.5 font-medium">
                    <MapPin className="size-4 text-brand" aria-hidden /> {a.label ?? a.name}
                  </p>
                  <p className="mt-1 text-ink-muted">
                    {[a.line1, a.line2, a.city, a.pincode].filter(Boolean).join(', ')}
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-muted">Add a delivery address to continue.</p>
          )}
        </section>

        <section aria-labelledby="pay-h">
          <h2 id="pay-h" className="mb-3 font-serif text-xl text-brand-deep">
            Payment
          </h2>
          <div role="radiogroup" aria-labelledby="pay-h" className="grid gap-3 sm:grid-cols-2">
            {[
              ['ONLINE', CreditCard, 'Pay online', 'UPI, cards, net banking'],
              [
                'COD',
                Banknote,
                'Cash on delivery',
                'Limits apply. Deposit may be collected online.',
              ],
            ].map(([v, Icon, title, sub]) => (
              <button
                key={v}
                role="radio"
                aria-checked={method === v}
                onClick={() => setMethod(v)}
                className={cn(
                  'rounded-lg border bg-surface p-4 text-left',
                  method === v
                    ? 'border-brand ring-2 ring-brand/30'
                    : 'border-line hover:border-gold',
                )}
              >
                <p className="flex items-center gap-2 font-medium">
                  <Icon className="size-4 text-brand" aria-hidden /> {title}
                </p>
                <p className="mt-1 text-xs text-ink-muted">{sub}</p>
              </button>
            ))}
          </div>
        </section>
      </div>

      <aside className="h-fit border-t-2 border-brand bg-blush/50 p-5" aria-label="Order summary">
        <ul className="space-y-2 text-sm">
          {cart.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-2">
              <span className="line-clamp-1">
                {i.product.title}{' '}
                <span className="text-ink-muted">({i.mode === 'RENT' ? 'rent' : 'buy'})</span>
              </span>
              <span>{formatPaise(i.pricePaise)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
          {cart.totals.depositPaise ? (
            <div className="flex justify-between">
              <dt>Refundable deposits</dt>
              <dd>{formatPaise(cart.totals.depositPaise)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between font-semibold">
            <dt>Total</dt>
            <dd>{formatPaise(total)}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-ink-muted">
          Final amount, including any delivery fee and taxes, is calculated securely when you place
          the order.
        </p>
        {error ? (
          <p className="mt-3 rounded-lg bg-danger-tint p-3 text-sm text-danger-ink" role="alert">
            {error}
          </p>
        ) : null}
        <Button size="lg" className="mt-4 w-full" disabled={!selected || busy} onClick={placeOrder}>
          {busy ? 'Placing order…' : method === 'COD' ? 'Place order' : 'Pay and place order'}
        </Button>
      </aside>
    </div>
  );
}
