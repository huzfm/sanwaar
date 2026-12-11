'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, hasSessionHint, newIdempotencyKey, qs } from '@/lib/api';
import { payIntent } from '@/lib/pay';
import { addDaysYmd, formatPaise, todayYmd } from '@/lib/format';
import { useHasSession } from '@/hooks/use-session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';

export function BookingPanel({ artist }) {
  const router = useRouter();
  const qc = useQueryClient();
  const signedIn = useHasSession();
  const [serviceId, setServiceId] = useState(artist.services[0]?.id ?? '');
  const [date, setDate] = useState(addDaysYmd(todayYmd(), 2));
  const [slot, setSlot] = useState(null);
  const [location, setLocation] = useState(artist.offersStudio ? 'STUDIO' : 'CUSTOMER_ADDRESS');
  const [addressId, setAddressId] = useState('');
  const [busy, setBusy] = useState(false);
  const idem = useRef(null); // created lazily on first submit (not during render)
  const service = artist.services.find((s) => s.id === serviceId);

  const slots = useQuery({
    queryKey: ['slots', artist.slug, serviceId, date],
    queryFn: () => api(`/artists/${artist.slug}/slots${qs({ serviceId, date })}`),
    enabled: Boolean(serviceId && date),
  });
  const addresses = useQuery({
    queryKey: ['addresses'],
    queryFn: () => api('/addresses'),
    enabled: signedIn && location === 'CUSTOMER_ADDRESS',
  });
  const chosenAddress =
    addressId || addresses.data?.find((a) => a.isDefault)?.id || addresses.data?.[0]?.id || '';

  async function book() {
    if (!hasSessionHint('web'))
      return router.push(`/login?next=${encodeURIComponent(`/artists/${artist.slug}`)}`);
    setBusy(true);
    try {
      const { booking, payment } = await api('/artist-bookings', {
        method: 'POST',
        headers: { 'Idempotency-Key': (idem.current ??= newIdempotencyKey()) },
        body: {
          artistId: artist.id,
          serviceId,
          startsAt: slot,
          locationType: location,
          ...(location === 'CUSTOMER_ADDRESS' ? { addressId: chosenAddress } : {}),
        },
      });
      if (payment) {
        const r = await payIntent(payment, {
          description: `${service.name} with ${artist.displayName}`,
        });
        if (r === 'paid') toast.success('Booking confirmed!');
        else
          toast.message('Payment not completed. Pay from your bookings before the hold expires.');
      }
      qc.invalidateQueries({ queryKey: ['bookings'] });
      router.push(`/bookings?highlight=${booking.id}`);
    } catch (e) {
      idem.current = newIdempotencyKey();
      toast.error(e.details?.[0]?.message ?? e.message);
      slots.refetch();
    } finally {
      setBusy(false);
    }
  }

  if (!artist.services.length)
    return (
      <aside className="border-t border-line py-5">
        <h2 className="text-xl">Booking unavailable</h2>
        <p className="mt-2 text-sm text-ink-muted">This artist has no bookable services yet.</p>
        <Link href="/artists" className="text-sm text-brand underline">
          Browse artists
        </Link>
      </aside>
    );
  return (
    <aside className="h-fit border-t-2 border-brand bg-surface p-4 sm:p-6" aria-labelledby="book-h">
      <h2 id="book-h" className="font-serif text-2xl text-brand-deep">
        Book a session
      </h2>
      <div className="mt-4 space-y-4">
        <div>
          <label htmlFor="svc" className="mb-1.5 block text-sm font-medium">
            Service
          </label>
          <NativeSelect
            id="svc"
            value={serviceId}
            onChange={(e) => {
              setServiceId(e.target.value);
              setSlot(null);
            }}
          >
            {artist.services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {formatPaise(s.pricePaise)} · {Math.round(s.durationMinutes / 6) / 10} h
              </option>
            ))}
          </NativeSelect>
          {service?.description ? (
            <p className="mt-1 text-xs text-ink-muted">{service.description}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="date" className="mb-1.5 block text-sm font-medium">
            Date
          </label>
          <Input
            id="date"
            type="date"
            min={todayYmd()}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setSlot(null);
            }}
            className="bg-surface"
          />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Time</legend>
          {!date ? (
            <p className="text-sm text-ink-muted">Choose a date to see available times.</p>
          ) : slots.isError ? (
            <div role="alert" className="text-sm">
              <p>Available times could not load.</p>
              <Button variant="link" onClick={() => slots.refetch()}>
                Try again
              </Button>
            </div>
          ) : slots.isPending ? (
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-9 animate-pulse rounded-md bg-blush" />
              ))}
            </div>
          ) : slots.data?.length ? (
            <div className="grid grid-cols-3 gap-2" role="radiogroup">
              {slots.data.map((s) => (
                <button
                  key={s.startsAt}
                  role="radio"
                  aria-checked={slot === s.startsAt}
                  onClick={() => setSlot(s.startsAt)}
                  className={cn(
                    'h-9 rounded-md border text-sm',
                    slot === s.startsAt
                      ? 'border-brand bg-brand text-white'
                      : 'border-line hover:border-teal',
                  )}
                >
                  {s.time}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-muted">No free times on this day. Try another date.</p>
          )}
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Where</legend>
          <div className="grid grid-cols-2 gap-2" role="radiogroup">
            {[
              ['CUSTOMER_ADDRESS', 'At my place'],
              ...(artist.offersStudio ? [['STUDIO', 'At the studio']] : []),
            ].map(([v, l]) => (
              <button
                key={v}
                role="radio"
                aria-checked={location === v}
                onClick={() => setLocation(v)}
                className={cn(
                  'h-9 rounded-md border text-sm',
                  location === v ? 'border-teal bg-teal-tint text-teal-ink' : 'border-line',
                )}
              >
                {l}
              </button>
            ))}
          </div>
          {location === 'CUSTOMER_ADDRESS' && signedIn ? (
            addresses.data?.length ? (
              <NativeSelect
                className="mt-2"
                aria-label="Address"
                value={chosenAddress}
                onChange={(e) => setAddressId(e.target.value)}
              >
                {addresses.data.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label ?? a.name} — {a.line1}, {a.pincode}
                  </option>
                ))}
              </NativeSelect>
            ) : addresses.isError ? (
              <p role="alert" className="text-sm">
                Addresses could not load.{' '}
                <button className="text-brand underline" onClick={() => addresses.refetch()}>
                  Try again
                </button>
              </p>
            ) : addresses.isSuccess ? (
              <p className="mt-2 text-sm text-ink-muted">
                Add an address in{' '}
                <Link className="text-brand underline" href="/account">
                  your account
                </Link>{' '}
                first.
              </p>
            ) : null
          ) : null}
          {location === 'CUSTOMER_ADDRESS' && artist.travelFeePaise ? (
            <p className="mt-1 text-xs text-ink-muted">
              Travel fee {formatPaise(artist.travelFeePaise)} applies.
            </p>
          ) : null}
        </fieldset>
        <Button
          size="lg"
          className="w-full"
          disabled={
            !slot ||
            slots.isError ||
            busy ||
            (location === 'CUSTOMER_ADDRESS' && signedIn && !chosenAddress)
          }
          onClick={book}
        >
          {busy
            ? 'Booking…'
            : slot && location === 'CUSTOMER_ADDRESS' && signedIn && !chosenAddress
              ? 'Choose an address'
              : slot
                ? `Book for ${formatPaise((service?.pricePaise ?? 0) + (location === 'CUSTOMER_ADDRESS' ? artist.travelFeePaise : 0))}`
                : 'Choose a time'}
        </Button>
        <p className="text-xs text-ink-muted">
          Cancellation refunds depend on how early you cancel. Your booking shows the exact
          schedule.
        </p>
      </div>
    </aside>
  );
}
