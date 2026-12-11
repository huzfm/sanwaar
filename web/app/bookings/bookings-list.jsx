'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarHeart, Clock, MapPin, Star } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { payIntent } from '@/lib/pay';
import { formatDateTime, formatPaise, humanize, statusVariant } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { EmptyState } from '@/components/site/empty-state';
import { ReviewForm } from '@/components/orders/review-form';
import { cn } from '@/lib/utils';

export function BookingsList() {
  const highlight = useSearchParams().get('highlight');
  const qc = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['bookings'],
    queryFn: () => api('/artist-bookings?limit=50'),
  });
  const pay = useMutation({
    mutationFn: async (b) =>
      payIntent(await api(`/artist-bookings/${b.id}/pay`, { method: 'POST' }), {
        description: `Booking ${b.bookingNumber}`,
      }),
    onSuccess: (r) => {
      if (r === 'paid') toast.success('Booking confirmed');
      qc.invalidateQueries({ queryKey: ['bookings'] });
    },
    onError: (e) => toast.error(e.message),
  });
  const cancel = useMutation({
    mutationFn: (b) => api(`/artist-bookings/${b.id}/cancel`, { method: 'POST', body: {} }),
    onSuccess: (b) => {
      toast.success(
        b.refundedPaise
          ? `Cancelled. ${formatPaise(b.refundedPaise)} will be refunded.`
          : 'Booking cancelled',
      );
      qc.invalidateQueries({ queryKey: ['bookings'] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (isPending)
    return (
      <div className="mt-6 space-y-3">
        {[0, 1].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-lg bg-blush" />
        ))}
      </div>
    );
  if (isError)
    return (
      <EmptyState
        className="mt-6"
        title="We couldn't load your bookings"
        action={<Button onClick={() => refetch()}>Try again</Button>}
      />
    );
  if (!data.length)
    return (
      <EmptyState
        className="mt-6"
        icon={CalendarHeart}
        title="No bookings yet"
        action={
          <Button asChild>
            <Link href="/artists">Find an artist</Link>
          </Button>
        }
      />
    );

  return (
    <ul className="mt-6 space-y-3">
      {data.map((b) => {
        const upcoming = new Date(b.startsAt) > new Date();
        return (
          <li
            key={b.id}
            className={cn(
              'rounded-lg border bg-surface p-4',
              highlight === b.id ? 'border-teal ring-2 ring-teal/30' : 'border-line',
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">
                  {b.service?.name} with{' '}
                  {b.artist?.slug ? (
                    <Link className="text-brand hover:underline" href={`/artists/${b.artist.slug}`}>
                      {b.artist.displayName}
                    </Link>
                  ) : (
                    b.artist?.displayName
                  )}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-muted">
                  <Clock className="size-4" aria-hidden /> {formatDateTime(b.startsAt)}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-muted">
                  <MapPin className="size-4" aria-hidden />{' '}
                  {b.locationType === 'STUDIO'
                    ? 'At the studio'
                    : [b.address?.line1, b.address?.city].filter(Boolean).join(', ')}
                </p>
              </div>
              <div className="text-right">
                <Badge variant={statusVariant(b.status)}>{humanize(b.status)}</Badge>
                <p className="mt-1 text-sm font-semibold">{formatPaise(b.totalPaise)}</p>
                <p className="text-xs text-ink-muted">#{b.bookingNumber}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {b.holdExpiresAt ? (
                <Button size="sm" disabled={pay.isPending} onClick={() => pay.mutate(b)}>
                  Pay now (hold until {formatDateTime(b.holdExpiresAt)})
                </Button>
              ) : null}
              {upcoming && ['PENDING', 'CONFIRMED'].includes(b.status) ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-danger-ink"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate(b)}
                >
                  Cancel
                </Button>
              ) : null}
              {b.status === 'COMPLETED' ? (
                <Dialog>
                  <DialogTrigger asChild>
                    <Button size="sm" variant="outline">
                      <Star aria-hidden /> Review
                    </Button>
                  </DialogTrigger>
                  <DialogContent title={`Review ${b.artist?.displayName}`}>
                    <ReviewForm target={{ bookingId: b.id }} />
                  </DialogContent>
                </Dialog>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
