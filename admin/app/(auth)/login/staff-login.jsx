'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { homeFor } from '@/hooks/use-staff';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { cn } from '@/lib/utils';

const safeNext = (n) =>
  n && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : null;
const msg = (e) => e?.details?.[0]?.message ?? e?.message ?? 'Something went wrong';

/**
 * Staff sign-in state machine driven by the API:
 * password → (CHANGE_PASSWORD) → (SETUP_TOTP → ENABLE) → (VERIFY_TOTP) → DONE.
 * Vendors, artists and delivery executives may also sign in with a phone OTP.
 */
export function StaffLogin() {
  const sp = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const [step, setStep] = useState({ name: 'START' });
  const [method, setMethod] = useState('password');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function advance(r) {
    setError('');
    if (r.step === 'DONE') {
      qc.setQueryData(['staff-me'], r.user);
      router.replace(safeNext(sp.get('next')) ?? homeFor(r.user.role));
      return;
    }
    setStep({ name: r.step, challengeToken: r.challengeToken });
  }

  async function run(fn) {
    setBusy(true);
    setError('');
    try {
      advance(await fn());
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  }

  const card = 'rounded-2xl border border-gold/40 bg-surface p-6 shadow-soft';

  if (step.name === 'CHANGE_PASSWORD')
    return (
      <form
        className={cn(card, 'space-y-4')}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (f.get('p1') !== f.get('p2')) return setError('Passwords do not match');
          run(() =>
            api('/staff-auth/password/initial', {
              method: 'POST',
              body: { challengeToken: step.challengeToken, newPassword: f.get('p1') },
            }),
          );
        }}
      >
        <h1 className="font-serif text-xl text-brand-deep">Set a new password</h1>
        <p className="text-sm text-ink-muted">
          This is your first sign-in. Choose a password only you know.
        </p>
        <Field
          id="p1"
          label="New password"
          hint="At least 10 characters, with a letter and a number."
        >
          <Input
            id="p1"
            name="p1"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
          />
        </Field>
        <Field id="p2" label="Confirm password">
          <Input
            id="p2"
            name="p2"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
          />
        </Field>
        {error ? (
          <p className="text-sm text-danger-ink" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={busy}>
          Continue
        </Button>
      </form>
    );

  if (step.name === 'SETUP_TOTP')
    return <TotpSetup card={card} challengeToken={step.challengeToken} onDone={advance} />;

  if (step.name === 'VERIFY_TOTP')
    return (
      <form
        className={cn(card, 'space-y-4')}
        onSubmit={(e) => {
          e.preventDefault();
          run(() =>
            api('/staff-auth/totp/verify', {
              method: 'POST',
              body: {
                challengeToken: step.challengeToken,
                code: new FormData(e.currentTarget).get('code'),
              },
            }),
          );
        }}
      >
        <h1 className="flex items-center gap-2 font-serif text-xl text-brand-deep">
          <ShieldCheck className="size-5" aria-hidden /> Two-step verification
        </h1>
        <Field id="code" label="Code from your authenticator app">
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            autoFocus
            className="text-center text-lg tracking-[0.5em]"
          />
        </Field>
        {error ? (
          <p className="text-sm text-danger-ink" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={busy}>
          Verify
        </Button>
      </form>
    );

  return (
    <div className={card}>
      <h1 className="font-serif text-xl text-brand-deep">Sign in</h1>
      <p className="text-sm text-ink-muted">Staff, partners, artists and delivery team.</p>
      <div role="tablist" className="mt-4 mb-5 grid grid-cols-2 rounded-xl bg-muted p-1">
        {[
          ['password', 'Email & password'],
          ['otp', 'Mobile OTP'],
        ].map(([v, l]) => (
          <button
            key={v}
            role="tab"
            aria-selected={method === v}
            onClick={() => {
              setMethod(v);
              setError('');
            }}
            className={cn(
              'rounded-lg py-2 text-sm font-medium',
              method === v ? 'bg-surface text-brand-deep shadow-sm' : 'text-ink-muted',
            )}
          >
            {l}
          </button>
        ))}
      </div>
      {method === 'password' ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run(() =>
              api('/staff-auth/login', {
                method: 'POST',
                body: { email: f.get('email'), password: f.get('password') },
              }),
            );
          }}
        >
          <Field id="email" label="Email">
            <Input id="email" name="email" type="email" required autoComplete="username" />
          </Field>
          <Field id="password" label="Password">
            <Input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </Field>
          {error ? (
            <p className="text-sm text-danger-ink" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
          <ForgotPassword />
        </form>
      ) : (
        <OtpLogin onDone={advance} />
      )}
      <p className="mt-5 border-t border-line pt-4 text-center text-sm text-ink-muted">
        Want to sell or rent out bridal wear?{' '}
        <Link href="/signup" className="text-brand underline underline-offset-4">
          Become a partner
        </Link>
      </p>
    </div>
  );
}

/** @type {Map<string, Promise<any>>} */
const setupRequests = new Map();

function TotpSetup({ card, challengeToken, onDone }) {
  const [data, setData] = useState(null);
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // The challenge token is single-use, so request setup at most once per token
    // (React Strict Mode runs effects twice in development).
    let request = setupRequests.get(challengeToken);
    if (!request) {
      request = api('/staff-auth/totp/setup', { method: 'POST', body: { challengeToken } });
      setupRequests.set(challengeToken, request);
    }
    let live = true;
    request
      .then(async (d) => {
        // Rendered locally; the secret never leaves the browser to a third-party QR service.
        const url = await QRCode.toDataURL(d.otpauthUrl, { margin: 1, width: 200 });
        if (!live) return;
        setData(d);
        setQr(url);
      })
      .catch((e) => live && setError(msg(e)));
    return () => {
      live = false;
    };
  }, [challengeToken]);

  return (
    <form
      className={cn(card, 'space-y-4')}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          onDone(
            await api('/staff-auth/totp/enable', {
              method: 'POST',
              body: {
                challengeToken: data.challengeToken,
                code: new FormData(e.currentTarget).get('code'),
              },
            }),
          );
        } catch (err) {
          setError(msg(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1 className="flex items-center gap-2 font-serif text-xl text-brand-deep">
        <ShieldCheck className="size-5" aria-hidden /> Set up two-step verification
      </h1>
      <p className="text-sm text-ink-muted">
        Your role requires an authenticator app (Google Authenticator, Microsoft Authenticator,
        1Password…). Scan the code, then enter the 6 digits it shows.
      </p>
      {qr ? (
        // eslint-disable-next-line @next/next/no-img-element -- local data: URL, nothing to optimise
        <img
          src={qr}
          alt="QR code for your authenticator app"
          width={200}
          height={200}
          className="mx-auto rounded-lg border border-line"
        />
      ) : (
        <div className="mx-auto size-50 animate-pulse rounded-lg bg-muted" />
      )}
      {data ? (
        <p className="text-center text-xs text-ink-muted">
          Can&apos;t scan? Enter this key:{' '}
          <code className="font-mono text-ink break-all select-all">{data.secret}</code>
        </p>
      ) : null}
      <Field id="code" label="6-digit code">
        <Input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          className="text-center text-lg tracking-[0.5em]"
        />
      </Field>
      {error ? (
        <p className="text-sm text-danger-ink" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={!data || busy}>
        Turn on and continue
      </Button>
    </form>
  );
}

function OtpLogin({ onDone }) {
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          if (!sent) {
            await api('/staff-auth/otp/request', { method: 'POST', body: { phone } });
            setSent(true);
          } else {
            onDone(
              await api('/staff-auth/otp/verify', {
                method: 'POST',
                body: { phone, code: new FormData(e.currentTarget).get('code') },
              }),
            );
          }
        } catch (err) {
          setError(msg(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field id="phone" label="Mobile number">
        <Input
          id="phone"
          type="tel"
          inputMode="numeric"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={sent}
          autoComplete="tel-national"
        />
      </Field>
      {sent ? (
        <Field
          id="code"
          label="6-digit code"
          hint="If this number belongs to an account, a code is on its way."
        >
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            autoFocus
            className="text-center text-lg tracking-[0.5em]"
          />
        </Field>
      ) : null}
      {error ? (
        <p className="text-sm text-danger-ink" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={busy}>
        {sent ? 'Verify' : 'Send code'}
      </Button>
      <p className="text-xs text-ink-muted">
        Admins and managers must use email, password and an authenticator app.
      </p>
    </form>
  );
}

function ForgotPassword() {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [email, setEmail] = useState('');
  if (!open)
    return (
      <button
        type="button"
        className="text-sm text-brand underline underline-offset-4"
        onClick={() => setOpen(true)}
      >
        Forgot password?
      </button>
    );
  if (done)
    return (
      <p className="text-sm text-emerald-ink" role="status">
        If an account exists, a reset link has been sent.
      </p>
    );
  return (
    <div className="flex gap-2">
      <label htmlFor="fp" className="sr-only">
        Email for reset link
      </label>
      <Input
        id="fp"
        type="email"
        placeholder="Your email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Button
        type="button"
        variant="outline"
        onClick={async () => {
          await api('/staff-auth/password/forgot', { method: 'POST', body: { email } }).catch(
            () => {},
          );
          setDone(true);
        }}
      >
        Send
      </Button>
    </div>
  );
}
