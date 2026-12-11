'use client';

import { WorkspaceLoading, WorkspaceError } from '@/components/admin/request-state';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { humanize } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { useStaff } from '@/hooks/use-staff';
import { PageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const SYSTEM = ['tax', 'privacy'];
const hintFor = (k) =>
  k.endsWith('Bps')
    ? 'basis points (100 = 1%)'
    : k.endsWith('Paise')
      ? 'paise (100 = ₹1)'
      : k.endsWith('Minutes')
        ? 'minutes'
        : k.endsWith('Days')
          ? 'days'
          : k.endsWith('Hours')
            ? 'hours'
            : '';
const label = (k) =>
  humanize(k.replace(/([A-Z])/g, '_$1').toUpperCase()).replace(/ bps| paise/i, '');

export default function SettingsPage() {
  const { data, isPending, refetch, error } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => api('/admin/settings'),
  });
  const { data: me } = useStaff();
  if (isPending) return <WorkspaceLoading label="settings" />;
  if (error) return <WorkspaceError label="settings" error={error} retry={refetch} />;

  return (
    <>
      <PageHeader
        title="Settings"
        description="Business rules applied on the server. Every change is validated and audited."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        {Object.entries(data).map(([key, value]) => (
          <SettingCard
            key={key}
            name={key}
            value={value}
            locked={SYSTEM.includes(key) && me?.role !== 'SUPER_ADMIN'}
          />
        ))}
      </div>
    </>
  );
}

function SettingCard({ name, value, locked }) {
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        typeof v === 'object' ? JSON.stringify(v, null, 2) : v,
      ]),
    ),
  );
  const [jsonError, setJsonError] = useState('');
  const save = useAction(
    (v) => api(`/admin/settings/${name}`, { method: 'PUT', body: { value: v } }),
    { invalidate: ['admin-settings'], success: `${humanize(name)} saved` },
  );
  function submit(e) {
    e.preventDefault();
    try {
      const out = {};
      for (const [k, orig] of Object.entries(value)) {
        const d = draft[k];
        out[k] =
          typeof orig === 'number'
            ? Number(d)
            : typeof orig === 'boolean'
              ? Boolean(d)
              : typeof orig === 'object' && orig !== null
                ? JSON.parse(d)
                : d;
      }
      setJsonError('');
      save.mutate(out);
    } catch {
      setJsonError('One of the list fields is not valid JSON.');
    }
  }
  return (
    <form onSubmit={submit} className="rounded-xl border border-line bg-surface p-4 text-sm">
      <fieldset disabled={locked} className="space-y-3">
        <legend className="mb-2 font-serif text-lg text-brand-deep">
          {humanize(name)}{' '}
          {locked ? (
            <span className="font-sans text-xs text-ink-muted">(super admin only)</span>
          ) : null}
        </legend>
        {Object.entries(value).map(([k, v]) => {
          const id = `${name}-${k}`;
          return typeof v === 'boolean' ? (
            <label key={k} className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-brand"
                checked={Boolean(draft[k])}
                onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.checked }))}
              />{' '}
              {label(k)}
            </label>
          ) : (
            <div key={k}>
              <label htmlFor={id} className="text-ink">
                {label(k)}{' '}
                {hintFor(k) ? <span className="text-xs text-ink-muted">· {hintFor(k)}</span> : null}
              </label>
              {typeof v === 'object' && v !== null ? (
                <Textarea
                  id={id}
                  className="mt-1 font-mono text-xs"
                  rows={4}
                  value={draft[k]}
                  onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                />
              ) : (
                <Input
                  id={id}
                  className="mt-1"
                  inputMode={typeof v === 'number' ? 'numeric' : undefined}
                  value={draft[k] ?? ''}
                  onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                />
              )}
            </div>
          );
        })}
        {jsonError ? (
          <p className="text-danger-ink" role="alert">
            {jsonError}
          </p>
        ) : null}
        {save.error?.details ? (
          <p className="text-danger-ink" role="alert">
            {save.error.details.map((x) => `${x.path}: ${x.message}`).join('; ')}
          </p>
        ) : null}
        <Button size="sm" type="submit" disabled={save.isPending}>
          Save
        </Button>
      </fieldset>
    </form>
  );
}
