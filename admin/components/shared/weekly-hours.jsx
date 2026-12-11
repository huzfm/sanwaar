'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const toHm = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = (hm) => {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
};

/** Weekly working hours editor (one window per day, IST). Used by admins and by artists themselves. */
export function WeeklyHours({ value = [], onSave, saving }) {
  const [rows, setRows] = useState(() =>
    DAYS.map((_, weekday) => {
      const w = value.find((v) => v.weekday === weekday);
      return {
        weekday,
        on: Boolean(w),
        start: toHm(w?.startMinute ?? 600),
        end: toHm(w?.endMinute ?? 1140),
      };
    }),
  );
  const set = (i, patch) => setRows((r) => r.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const invalid = rows.filter((r) => r.on && !(toMin(r.end) > toMin(r.start)));
  return (
    <div>
      <ul className="divide-y divide-line">
        {rows.map((r, i) => (
          <li
            key={r.weekday}
            className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-3 text-sm sm:grid-cols-[8rem_7rem_auto_7rem] sm:justify-start"
          >
            <label className="col-span-3 flex items-center gap-2 sm:col-span-1">
              <input
                type="checkbox"
                className="size-4 accent-brand"
                checked={r.on}
                onChange={(e) => set(i, { on: e.target.checked })}
              />{' '}
              {DAYS[r.weekday]}
            </label>
            <Input
              type="time"
              aria-label={`${DAYS[r.weekday]} start`}
              className="min-w-0"
              disabled={!r.on}
              value={r.start}
              onChange={(e) => set(i, { start: e.target.value })}
            />
            <span className="text-ink-muted">to</span>
            <Input
              type="time"
              aria-label={`${DAYS[r.weekday]} end`}
              className="min-w-0"
              disabled={!r.on}
              value={r.end}
              onChange={(e) => set(i, { end: e.target.value })}
            />
          </li>
        ))}
      </ul>
      {invalid.length > 0 && (
        <p className="mt-2 text-sm text-danger-ink" role="alert">
          Choose an end time after the start time for{' '}
          {invalid.map((r) => DAYS[r.weekday]).join(', ')}.
        </p>
      )}
      <Button
        size="sm"
        className="mt-3"
        disabled={saving || invalid.length > 0}
        onClick={() =>
          onSave(
            rows
              .filter((r) => r.on && toMin(r.end) > toMin(r.start))
              .map((r) => ({
                weekday: r.weekday,
                startMinute: toMin(r.start),
                endMinute: toMin(r.end),
              })),
          )
        }
      >
        {saving ? 'Saving…' : 'Save hours'}
      </Button>
    </div>
  );
}
