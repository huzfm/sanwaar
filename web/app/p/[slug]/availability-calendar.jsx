'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

/**
 * Month grid of rental start dates. Booked, buffer and out-of-window dates are disabled;
 * the server computes availability (including cleaning buffers) for the chosen size and length.
 */
export function AvailabilityCalendar({ slug, size, days, value, onChange }) {
  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const first = ymd(cursor.y, cursor.m, 1);
  const lastDay = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const last = ymd(cursor.y, cursor.m, lastDay);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['availability', slug, size, days, first],
    queryFn: () =>
      api(`/products/${slug}/availability${qs({ size, days, from: first, to: last })}`),
  });
  const avail = useMemo(
    () => new Map((data?.days ?? []).map((d) => [d.date, d.available])),
    [data],
  );
  const lead = (new Date(cursor.y, cursor.m, 1).getDay() + 6) % 7; // Monday-first
  const label = new Date(cursor.y, cursor.m, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const canPrev = cursor.y > now.getFullYear() || cursor.m > now.getMonth();
  const move = (delta) =>
    setCursor(({ y, m }) => ({
      y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y,
      m: (m + delta + 12) % 12,
    }));

  return (
    <div className="rounded-lg border border-line p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          className="grid size-10 place-items-center rounded-md hover:bg-blush disabled:opacity-30"
          onClick={() => move(-1)}
          disabled={!canPrev}
          aria-label="Previous month"
        >
          <ChevronLeft className="size-4" />
        </button>
        <p className="text-sm font-medium" aria-live="polite">
          {label}
        </p>
        <button
          className="grid size-10 place-items-center rounded-md hover:bg-blush"
          onClick={() => move(1)}
          aria-label="Next month"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div
        role="group"
        aria-label={`Available start dates, ${label}`}
        className="grid grid-cols-7 gap-1 text-center text-sm"
      >
        {WEEKDAYS.map((w) => (
          <div key={w} aria-hidden className="py-1 text-xs text-ink-muted">
            {w}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`l${i}`} />
        ))}
        {Array.from({ length: lastDay }, (_, i) => {
          const d = ymd(cursor.y, cursor.m, i + 1);
          const ok = avail.get(d) === true;
          const selected = value === d;
          return (
            <button
              key={d}
              type="button"
              disabled={!ok}
              aria-pressed={selected}
              aria-label={`${i + 1} ${label}${ok ? '' : ', unavailable'}`}
              onClick={() => onChange(d)}
              className={cn(
                'min-h-9 rounded-md text-sm transition-colors',
                isPending && 'animate-pulse',
                ok
                  ? 'text-ink hover:bg-blush'
                  : 'cursor-not-allowed text-ink-muted/40 line-through',
                selected && 'bg-brand text-white hover:bg-brand',
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      {isError ? (
        <p role="alert" className="mt-2 text-sm text-danger-ink">
          Dates could not load.{' '}
          <button type="button" className="underline" onClick={() => refetch()}>
            Try again
          </button>
        </p>
      ) : null}
      <p className="mt-2 flex items-center gap-3 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <span className="size-3 rounded bg-brand" /> Selected
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-3 rounded border border-line line-through" /> Booked or unavailable
        </span>
      </p>
    </div>
  );
}
