'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { WeeklyHours } from '@/components/shared/weekly-hours';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function ArtistSchedule() {
  const profile = useQuery({ queryKey: ['artist-profile'], queryFn: () => api('/artist/profile') });
  const timeOff = useQuery({
    queryKey: ['artist-timeoff'],
    queryFn: () => api('/artist/time-off'),
  });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const hours = useAction(
    (availability) => api('/artist/availability', { method: 'PUT', body: { availability } }),
    { invalidate: ['artist-profile'], success: 'Hours saved' },
  );
  const add = useAction(
    () =>
      api('/artist/time-off', {
        method: 'POST',
        body: {
          startsAt: new Date(from).toISOString(),
          endsAt: new Date(to).toISOString(),
          reason: reason || undefined,
        },
      }),
    {
      invalidate: ['artist-timeoff'],
      success: 'Time off added',
      onSuccess: () => {
        setFrom('');
        setTo('');
        setReason('');
      },
    },
  );
  const remove = useAction((id) => api(`/artist/time-off/${id}`, { method: 'DELETE' }), {
    invalidate: ['artist-timeoff'],
  });
  return (
    <>
      <PageHeader
        title="Schedule"
        description="Customers can book only inside your working hours, outside time off and existing bookings."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="mb-2 font-medium">Weekly hours (IST)</h2>
          {profile.data ? (
            <WeeklyHours
              value={profile.data.availability}
              onSave={(v) => hours.mutate(v)}
              saving={hours.isPending}
            />
          ) : (
            <div className="h-40 animate-pulse rounded bg-muted" />
          )}
        </section>
        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <h2 className="mb-2 font-medium">Time off</h2>
          <ul className="divide-y divide-line">
            {(timeOff.data ?? []).map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  {formatDateTime(t.startsAt)} – {formatDateTime(t.endsAt)}{' '}
                  {t.reason ? <span className="text-ink-muted">· {t.reason}</span> : null}
                </span>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Remove time off"
                  onClick={() => remove.mutate(t.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
            {timeOff.data?.length === 0 ? (
              <li className="py-2 text-ink-muted">None planned.</li>
            ) : null}
          </ul>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="to-from" className="text-xs text-ink-muted">
                From
              </label>
              <Input
                id="to-from"
                type="datetime-local"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="to-to" className="text-xs text-ink-muted">
                To
              </label>
              <Input
                id="to-to"
                type="datetime-local"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <Input
              aria-label="Reason"
              placeholder="Reason (optional)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="sm:col-span-2"
            />
          </div>
          <Button
            size="sm"
            className="mt-2"
            disabled={!from || !to || add.isPending}
            onClick={() => add.mutate()}
          >
            Add time off
          </Button>
        </section>
      </div>
    </>
  );
}
