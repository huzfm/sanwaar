'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';

export function ResetForm() {
  const sp = useSearchParams();
  // Keep the single-use token in memory only, and strip it from the URL after mount.
  const [token] = useState(() => sp.get('token') ?? '');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    window.history.replaceState(null, '', '/reset-password');
  }, []);

  if (!token && !done)
    return (
      <div className="mt-5 border-y border-line py-5 text-center">
        <p role="alert" className="text-sm text-ink-muted">
          Open the reset link in your email, or request a new one from sign-in.
        </p>
        <Button variant="outline" asChild className="mt-4">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  if (done)
    return (
      <div className="mt-6 text-center">
        <p>Your password has been changed and other devices have been signed out.</p>
        <Button asChild className="mt-4">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );

  return (
    <form
      className="mt-6 space-y-4 rounded-2xl border border-gold/40 bg-surface p-6 shadow-soft"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (f.get('password') !== f.get('confirm')) return setError('Passwords do not match');
        setBusy(true);
        setError('');
        try {
          await api('/staff-auth/password/reset', {
            method: 'POST',
            body: { token, password: f.get('password') },
          });
          setDone(true);
        } catch (err) {
          setError(err.details?.[0]?.message ?? err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field
        id="password"
        label="New password"
        hint="At least 10 characters, with a letter and a number."
      >
        <Input
          id="password"
          name="password"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          className="bg-surface"
        />
      </Field>
      <Field id="confirm" label="Confirm password">
        <Input
          id="confirm"
          name="confirm"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          className="bg-surface"
        />
      </Field>
      {error ? (
        <p className="text-sm text-danger-ink" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy || !token}>
        {busy ? 'Saving…' : 'Save password'}
      </Button>
    </form>
  );
}
