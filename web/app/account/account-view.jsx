'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, LogOut, MapPin, Monitor, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useLogout, useMe } from '@/hooks/use-session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { AddressForm } from '@/components/account/address-form';

export function AccountView() {
  const { data: me, isPending } = useMe();
  const logout = useLogout();
  if (isPending) return <div className="mt-6 h-64 animate-pulse rounded-lg bg-blush" />;
  if (!me)
    return (
      <p className="mt-6">
        Please{' '}
        <Link className="text-brand underline" href="/login?next=/account">
          sign in
        </Link>
        .
      </p>
    );
  return (
    <div className="mt-6 space-y-6">
      <Profile me={me} />
      <Addresses />
      <Sessions />
      <Privacy />
      <Button variant="outline" onClick={() => logout.mutate()} disabled={logout.isPending}>
        <LogOut aria-hidden /> Sign out
      </Button>
    </div>
  );
}

function Section({ title, id, children, action }) {
  return (
    <section className="border-b border-line pb-6" aria-labelledby={id}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={id} className="font-serif text-xl text-brand-deep">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Profile({ me }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (body) => api('/auth/me', { method: 'PATCH', body }),
    onSuccess: (u) => {
      qc.setQueryData(['me'], u);
      toast.success('Profile saved');
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Section title="Profile" id="profile-h">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          save.mutate({ firstName: f.firstName, lastName: f.lastName || undefined });
        }}
      >
        <Field id="p-first" label="First name">
          <Input
            id="p-first"
            name="firstName"
            defaultValue={me.firstName ?? ''}
            required
            className="bg-surface"
          />
        </Field>
        <Field id="p-last" label="Last name">
          <Input
            id="p-last"
            name="lastName"
            defaultValue={me.lastName ?? ''}
            className="bg-surface"
          />
        </Field>
        <p className="text-sm text-ink-muted">
          Mobile: {me.phone ?? 'Not added'}{' '}
          {me.phoneVerified ? <Badge variant="approved">Verified</Badge> : null}
        </p>
        <p className="text-sm text-ink-muted">
          Email: {me.email ?? 'Not added'}{' '}
          {me.emailVerified ? <Badge variant="approved">Verified</Badge> : null}
        </p>
        <Button type="submit" className="w-fit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save profile'}
        </Button>
      </form>
    </Section>
  );
}

function Addresses() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const { data = [], isPending } = useQuery({
    queryKey: ['addresses'],
    queryFn: () => api('/addresses'),
  });
  const del = useMutation({
    mutationFn: (id) => api(`/addresses/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['addresses'] }),
    onError: (e) => toast.error(e.message),
  });
  return (
    <Section
      title="Addresses"
      id="addr-h"
      action={
        <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline" onClick={() => setEditing({})}>
              <Plus aria-hidden /> Add
            </Button>
          </DialogTrigger>
          <DialogContent title={editing?.id ? 'Edit address' : 'Add an address'}>
            {editing !== null ? (
              <AddressForm
                initial={editing.id ? editing : undefined}
                onSaved={() => setEditing(null)}
              />
            ) : null}
          </DialogContent>
        </Dialog>
      }
    >
      {isPending ? (
        <div className="h-20 animate-pulse rounded-lg bg-blush" />
      ) : data.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.map((a) => (
            <li key={a.id} className="rounded-lg border border-line p-3 text-sm">
              <p className="flex items-center gap-1.5 font-medium">
                <MapPin className="size-4 text-brand" aria-hidden /> {a.label ?? a.name}{' '}
                {a.isDefault ? <Badge variant="outline">Default</Badge> : null}
              </p>
              <p className="mt-1 text-ink-muted">
                {[a.line1, a.line2, a.city, a.pincode].filter(Boolean).join(', ')}
              </p>
              <div className="mt-2 flex gap-2">
                <Button size="xs" variant="ghost" onClick={() => setEditing(a)}>
                  <Pencil aria-hidden /> Edit
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  className="text-danger-ink"
                  onClick={() => del.mutate(a.id)}
                >
                  <Trash2 aria-hidden /> Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">No saved addresses yet.</p>
      )}
    </Section>
  );
}

function Sessions() {
  const qc = useQueryClient();
  const router = useRouter();
  const { data = [] } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => api('/auth/me/sessions'),
  });
  const revoke = useMutation({
    mutationFn: (familyId) => api(`/auth/me/sessions/${familyId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sessions'] }),
    onError: (e) => toast.error(e.message),
  });
  const all = useMutation({
    mutationFn: () => api('/auth/logout-all', { method: 'POST' }),
    onSuccess: () => {
      qc.clear();
      router.replace('/login');
    },
  });
  return (
    <Section
      title="Signed-in devices"
      id="sess-h"
      action={
        <Button size="sm" variant="outline" onClick={() => all.mutate()}>
          Sign out everywhere
        </Button>
      }
    >
      <ul className="divide-y divide-line">
        {data.map((s) => (
          <li key={s.familyId} className="flex items-center gap-3 py-2 text-sm">
            <Monitor className="size-4 text-ink-muted" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate">
                {s.userAgent ?? 'Unknown device'}{' '}
                {s.current ? <Badge variant="approved">This device</Badge> : null}
              </p>
              <p className="text-xs text-ink-muted">
                Last active {formatDateTime(s.lastUsedAt ?? s.createdAt)}
              </p>
            </div>
            {!s.current ? (
              <Button size="xs" variant="ghost" onClick={() => revoke.mutate(s.familyId)}>
                Sign out
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Privacy() {
  const [confirm, setConfirm] = useState('');
  const del = useMutation({
    mutationFn: () => api('/auth/me/delete', { method: 'POST', body: {} }),
    onSuccess: (r) =>
      toast.success(r?.message ?? 'Deletion requested. We will confirm by email or SMS.'),
    onError: (e) => toast.error(e.message),
  });
  async function exportData() {
    try {
      const data = await api('/auth/me/export');
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      const a = Object.assign(document.createElement('a'), {
        href: url,
        download: 'sanwaar-my-data.json',
      });
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e.message);
    }
  }
  return (
    <Section title="Your data" id="priv-h">
      <p className="text-sm text-ink-muted">
        Download a copy of your data or ask us to delete your account. Records we must keep by law
        (like invoices) are retained for the legal period.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={exportData}>
          <Download aria-hidden /> Download my data
        </Button>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="text-danger-ink">
              <Trash2 aria-hidden /> Delete account
            </Button>
          </DialogTrigger>
          <DialogContent
            title="Delete your account?"
            description="Open orders and bookings must be completed or cancelled first. This cannot be undone."
          >
            <label htmlFor="confirm-del" className="text-sm">
              Type <strong>DELETE</strong> to confirm
            </label>
            <Input
              id="confirm-del"
              className="mt-1 bg-surface"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <Button
              variant="destructive"
              className="mt-3 w-full"
              disabled={confirm !== 'DELETE' || del.isPending}
              onClick={() => del.mutate()}
            >
              Request deletion
            </Button>
          </DialogContent>
        </Dialog>
      </div>
    </Section>
  );
}
