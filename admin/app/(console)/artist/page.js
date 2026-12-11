'use client';

import { useState } from 'react';
import { MapPin, Phone } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime, formatPaise, humanize } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export default function ArtistBookings() {
  const [scope, setScope] = useState('upcoming');
  const list = useList(`artist-bookings-${scope}`, '/artist/bookings', { scope });
  const finish = useAction(
    ({ id, outcome }) =>
      api(`/artist/bookings/${id}/finish`, { method: 'POST', body: { outcome } }),
    {
      invalidate: ['artist-bookings-past', 'artist-bookings-upcoming'],
      success: 'Booking updated',
    },
  );
  return (
    <>
      <PageHeader
        title="Your bookings"
        description="Customer phone and full address appear once a booking is paid and confirmed."
      />
      <div role="tablist" className="mb-4 inline-grid grid-cols-2 rounded-xl bg-muted p-1">
        {['upcoming', 'past'].map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={scope === s}
            onClick={() => setScope(s)}
            className={cn(
              'rounded-lg px-4 py-1.5 text-sm capitalize',
              scope === s ? 'bg-surface font-medium shadow-sm' : 'text-ink-muted',
            )}
          >
            {s}
          </button>
        ))}
      </div>
      {list.loading ? (
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      ) : !list.rows?.length ? (
        <p className="text-sm text-ink-muted">No {scope} bookings.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.rows.map((b) => (
            <li key={b.id} className="rounded-xl border border-line bg-surface p-4 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{b.service?.name}</p>
                  <p className="text-ink-muted">
                    {formatDateTime(b.startsAt)} · {b.service?.durationMinutes} min
                  </p>
                </div>
                <StatusBadge status={b.status} />
              </div>
              <p className="mt-2">
                {b.customer.firstName}
                {b.customer.phone ? (
                  <a
                    className="ml-2 inline-flex items-center gap-1 text-brand"
                    href={`tel:${b.customer.phone}`}
                  >
                    <Phone className="size-3.5" aria-hidden />
                    {b.customer.phone}
                  </a>
                ) : null}
              </p>
              <p className="mt-1 flex items-start gap-1 text-ink-muted">
                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {b.locationType === 'STUDIO'
                  ? 'At your studio'
                  : [b.address?.line1, b.address?.landmark, b.address?.city, b.address?.pincode]
                      .filter(Boolean)
                      .join(', ')}
              </p>
              {b.notes ? <p className="mt-1 text-ink-muted">“{b.notes}”</p> : null}
              <p className="mt-2 text-xs text-ink-muted">
                Your earning {formatPaise(b.artistPayablePaise)} · #{b.bookingNumber} ·{' '}
                {humanize(b.locationType)}
              </p>
              {scope === 'past' && b.status === 'CONFIRMED' ? (
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => finish.mutate({ id: b.id, outcome: 'COMPLETED' })}
                  >
                    Mark done
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => finish.mutate({ id: b.id, outcome: 'NO_SHOW' })}
                  >
                    Customer didn&apos;t show
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
