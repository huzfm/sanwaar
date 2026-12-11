'use client';

import { useQuery } from '@tanstack/react-query';
import { Monitor } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime, humanize } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { useStaff } from '@/hooks/use-staff';
import { PageHeader } from '@/components/admin/page-header';
import { SimpleForm, fieldErrors } from '@/components/admin/simple-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';

export default function AccountPage() {
  const { data: me } = useStaff();
  const sessions = useQuery({
    queryKey: ['staff-sessions'],
    queryFn: () => api('/staff-auth/me/sessions'),
  });
  const profile = useAction((body) => api('/staff-auth/me', { method: 'PATCH', body }), {
    invalidate: ['staff-me'],
    success: 'Saved',
  });
  const pw = useAction((body) => api('/staff-auth/me/password', { method: 'POST', body }), {
    success: 'Password changed. Other devices were signed out.',
    invalidate: ['staff-sessions'],
  });
  const revoke = useAction((fid) => api(`/staff-auth/me/sessions/${fid}`, { method: 'DELETE' }), {
    invalidate: ['staff-sessions'],
  });
  if (!me) return null;
  return (
    <>
      <PageHeader
        title="Your account"
        description={`${me.email ?? me.phone} · ${humanize(me.role)}${me.totpEnabled ? ' · two-step verification on' : ''}`}
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="min-w-0 border-t border-line pt-4">
          <h2 className="mb-3 font-medium">Profile</h2>
          <SimpleForm
            initial={me}
            fields={[
              { name: 'firstName', label: 'First name', required: true },
              { name: 'lastName', label: 'Last name' },
            ]}
            onSubmit={(v) => profile.mutate(v)}
            submitting={profile.isPending}
          />
        </section>
        <section className="min-w-0 border-t border-line pt-4">
          <h2 className="mb-3 font-medium">Change password</h2>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              pw.mutate(
                { currentPassword: f.get('current') || undefined, newPassword: f.get('next') },
                { onSuccess: () => e.target.reset() },
              );
            }}
          >
            <Field id="cur" label="Current password">
              <Input id="cur" name="current" type="password" autoComplete="current-password" />
            </Field>
            <Field
              id="nxt"
              label="New password"
              error={fieldErrors(pw).newPassword}
              hint="At least 10 characters, with a letter and a number."
            >
              <Input
                id="nxt"
                name="next"
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
              />
            </Field>
            <Button size="sm" type="submit" disabled={pw.isPending}>
              Change password
            </Button>
          </form>
        </section>
        <section className="min-w-0 border-t border-line pt-4 lg:col-span-2">
          <h2 className="mb-2 font-medium">Signed-in devices</h2>
          {sessions.isError && (
            <p role="alert" className="text-sm">
              Devices could not load.{' '}
              <button className="text-brand underline" onClick={() => sessions.refetch()}>
                Try again
              </button>
            </p>
          )}
          <ul className="divide-y divide-line text-sm">
            {(sessions.data ?? []).map((s) => (
              <li key={s.familyId} className="flex min-w-0 flex-wrap items-center gap-3 py-2">
                <Monitor className="size-4 text-ink-muted" aria-hidden />
                <span className="min-w-0 flex-1 truncate">
                  {s.userAgent ?? 'Unknown'}{' '}
                  <span className="text-xs text-ink-muted">
                    · {s.ip} · last active {formatDateTime(s.lastUsedAt ?? s.createdAt)}
                  </span>
                </span>
                {s.current ? (
                  <Badge variant="approved">This device</Badge>
                ) : (
                  <Button size="xs" variant="ghost" onClick={() => revoke.mutate(s.familyId)}>
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
