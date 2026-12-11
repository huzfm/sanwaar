'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, Ruler, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api, hasSessionHint, qs } from '@/lib/api';
import { formatDate, formatPaise } from '@/lib/format';
import { useWishlistIds } from '@/hooks/use-session';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { AvailabilityCalendar } from './availability-calendar';
import { cn } from '@/lib/utils';

export function PurchasePanel({ product }) {
  const router = useRouter();
  const qc = useQueryClient();
  const canBuy = product.mode !== 'RENT';
  const canRent = product.mode !== 'BUY';
  const [mode, setMode] = useState(canRent ? 'RENT' : 'BUY');
  const sizes = product.sizes.filter((s) => (mode === 'BUY' ? s.availableToBuy : s.rentable));
  const [size, setSize] = useState('');
  const [days, setDays] = useState(product.rentalDurations?.[0] ?? product.rentPeriodDays ?? 3);
  const [start, setStart] = useState(null);
  const activeSize = sizes.some((s) => s.size === size) ? size : '';

  const { data: wish } = useWishlistIds();
  const wished = wish?.includes?.(product.id);

  const requireLogin = () => {
    if (hasSessionHint('web')) return false;
    router.push(`/login?next=${encodeURIComponent(`/p/${product.slug}`)}`);
    return true;
  };

  const add = useMutation({
    mutationFn: () =>
      api('/cart/items', {
        method: 'POST',
        body: {
          productId: product.id,
          size: activeSize,
          mode,
          ...(mode === 'RENT' ? { rentStart: start, rentDays: Number(days) } : {}),
        },
      }),
    onSuccess: (cart) => {
      qc.setQueryData(['cart'], cart);
      toast.success('Added to your bag', {
        action: { label: 'View bag', onClick: () => router.push('/cart') },
      });
    },
    onError: (e) => {
      if (e.status === 401) return requireLogin();
      toast.error(e.message);
    },
  });

  const wishlist = useMutation({
    mutationFn: () => api(`/wishlist/${product.id}`, { method: wished ? 'DELETE' : 'PUT' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wishlist-ids'] }),
    onError: (e) => toast.error(e.message),
  });

  const rentTotal = useMemo(() => {
    if (!product.rentPricePaise) return null;
    // Indicative only; the server prices the order at checkout.
    return Math.round(
      (product.rentPricePaise * Number(days)) / (product.rentPeriodDays || Number(days)),
    );
  }, [product.rentPricePaise, product.rentPeriodDays, days]);

  const ready = activeSize && (mode === 'BUY' || start);
  const missing = !activeSize
    ? 'Choose a size to continue.'
    : mode === 'RENT' && !start
      ? 'Choose the date you need it from.'
      : null;

  return (
    <div className="mt-6 border-y border-line py-5">
      {canBuy && canRent ? (
        <div
          role="radiogroup"
          aria-label="Rent or buy"
          className="mb-5 grid grid-cols-2 border-b border-line"
        >
          {[
            ['RENT', 'Rent'],
            ['BUY', 'Buy'],
          ].map(([v, l]) => (
            <button
              key={v}
              role="radio"
              aria-checked={mode === v}
              onClick={() => {
                setMode(v);
                setStart(null);
              }}
              className={cn(
                'border-b-2 py-3 text-sm font-medium',
                mode === v ? 'border-brand text-brand-deep' : 'border-transparent text-ink-muted',
              )}
            >
              {l}
            </button>
          ))}
        </div>
      ) : null}

      <p className="text-2xl font-semibold text-ink">
        {mode === 'RENT' ? (
          <>
            {formatPaise(rentTotal)}{' '}
            <span className="text-base font-normal text-ink-muted">for {days} days</span>
          </>
        ) : (
          formatPaise(product.salePricePaise)
        )}
      </p>
      {mode === 'RENT' && product.securityDepositPaise ? (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-muted">
          <ShieldCheck className="size-4 text-emerald-ink" aria-hidden /> Plus{' '}
          {formatPaise(product.securityDepositPaise)} refundable deposit
        </p>
      ) : null}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="size" className="text-sm font-medium">
              Size
            </label>
            {product.sizeChart?.rows?.length ? <SizeGuide chart={product.sizeChart} /> : null}
          </div>
          <NativeSelect
            id="size"
            value={activeSize}
            onChange={(e) => {
              setSize(e.target.value);
              setStart(null);
            }}
          >
            <option value="">Choose a size</option>
            {sizes.map((s) => (
              <option key={s.size} value={s.size}>
                {s.size}
                {s.label ? ` · ${s.label}` : ''}
              </option>
            ))}
          </NativeSelect>
          {!sizes.length ? (
            <p className="mt-1 text-sm text-danger-ink">
              Currently unavailable to {mode === 'BUY' ? 'buy' : 'rent'}.
            </p>
          ) : null}
        </div>
        {mode === 'RENT' ? (
          <div>
            <label htmlFor="days" className="mb-1.5 block text-sm font-medium">
              Rental length
            </label>
            <NativeSelect
              id="days"
              value={days}
              onChange={(e) => {
                setDays(Number(e.target.value));
                setStart(null);
              }}
            >
              {product.rentalDurations.map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </NativeSelect>
          </div>
        ) : null}
      </div>

      {mode === 'RENT' && activeSize ? (
        <div className="mt-5">
          <p className="mb-2 text-sm font-medium">Pick your start date</p>
          <AvailabilityCalendar
            slug={product.slug}
            size={activeSize}
            days={days}
            value={start}
            onChange={setStart}
          />
          {start ? (
            <p className="mt-2 text-sm text-ink">
              With you from <strong>{formatDate(start)}</strong> for {days} days.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 flex gap-2">
        <Button
          size="lg"
          className="h-12 flex-1 text-base"
          disabled={!ready || add.isPending}
          aria-describedby={missing ? 'purchase-missing' : undefined}
          onClick={() => !requireLogin() && add.mutate()}
        >
          {add.isPending ? 'Adding…' : mode === 'RENT' ? 'Rent this look' : 'Add to bag'}
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="h-12"
          aria-pressed={Boolean(wished)}
          aria-label={wished ? 'Remove from wishlist' : 'Save to wishlist'}
          onClick={() => !requireLogin() && wishlist.mutate()}
        >
          <Heart className={cn('size-5', wished && 'fill-brand text-brand')} />
        </Button>
      </div>
      {missing ? (
        <p id="purchase-missing" className="mt-2 text-sm text-ink-muted">
          {missing}
        </p>
      ) : null}
    </div>
  );
}

function SizeGuide({ chart }) {
  const cols = [...new Set(chart.rows.flatMap((r) => Object.keys(r)))];
  return (
    <Dialog>
      <DialogTrigger className="inline-flex items-center gap-1 text-sm text-brand hover:underline">
        <Ruler className="size-4" aria-hidden /> Size guide
      </DialogTrigger>
      <DialogContent
        title="Size guide"
        description={
          chart.unit ? `Measurements in ${chart.unit === 'in' ? 'inches' : chart.unit}.` : undefined
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                {cols.map((c) => (
                  <th key={c} scope="col" className="py-2 pr-4 font-medium capitalize">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chart.rows.map((r, i) => (
                <tr key={i} className="border-b border-line/60">
                  {cols.map((c) => (
                    <td key={c} className="py-2 pr-4">
                      {r[c] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          Not sure? Our team can help with fit before you order: use Help in the menu.
        </p>
      </DialogContent>
    </Dialog>
  );
}
