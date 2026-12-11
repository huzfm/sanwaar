'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { cn } from '@/lib/utils';

/** Only allow same-site relative redirects after login (no open redirects). */
function safeNext(next) {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
    ? next
    : '/';
}

export function LoginFlow() {
  const sp = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const next = safeNext(sp.get('next'));
  const [tab, setTab] = useState('phone');

  const done = (user) => {
    qc.setQueryData(['me'], user);
    toast.success(`Welcome${user?.firstName ? `, ${user.firstName}` : ''}`);
    router.replace(next);
    router.refresh();
  };

  return (
    <div className="mt-8 border-y border-line py-6">
      <div
        role="tablist"
        aria-label="Sign-in method"
        className="mb-6 grid grid-cols-2 rounded-lg bg-blush p-1"
      >
        {[
          ['phone', 'Mobile number'],
          ['email', 'Email'],
        ].map(([v, l]) => (
          <button
            key={v}
            role="tab"
            aria-selected={tab === v}
            onClick={() => setTab(v)}
            className={cn(
              'rounded-lg py-2 text-sm font-medium',
              tab === v ? 'bg-surface text-brand-deep shadow-sm' : 'text-ink-muted',
            )}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === 'phone' ? <PhoneFlow onDone={done} /> : <EmailFlow onDone={done} />}
      <p className="mt-6 text-center text-xs text-ink-muted">
        By continuing you agree to our{' '}
        <Link href="/policies" className="underline">
          terms and privacy policy
        </Link>
        .
      </p>
    </div>
  );
}

function errorText(e) {
  return e?.details?.[0]?.message ?? e?.message ?? 'Something went wrong';
}

function PhoneFlow({ onDone }) {
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [signupToken, setSignupToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function run(fn) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const request = () =>
    run(async () => {
      const r = await api('/auth/otp/request', { method: 'POST', body: { phone } });
      setStep('code');
      setCooldown(r?.resendInSec ?? 60);
    });

  const verify = () =>
    run(async () => {
      const r = await api('/auth/otp/verify', { method: 'POST', body: { phone, code } });
      if (r.status === 'SIGNUP_REQUIRED') {
        setSignupToken(r.signupToken);
        setStep('signup');
      } else onDone(r.user);
    });

  if (step === 'signup') return <SignupForm signupToken={signupToken} onDone={onDone} />;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        step === 'phone' ? request() : verify();
      }}
    >
      <Field id="phone" label="Mobile number" error={step === 'phone' ? error : ''}>
        <div className="flex">
          <span className="inline-flex items-center rounded-l-md border border-r-0 border-input bg-blush px-3 text-sm text-ink-muted">
            +91
          </span>
          <Input
            id="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            required
            maxLength={14}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={step === 'code'}
            className="rounded-l-none bg-surface"
            aria-invalid={Boolean(error && step === 'phone') || undefined}
          />
        </div>
      </Field>
      {step === 'code' ? (
        <>
          <Field id="code" label="6-digit code" error={error} hint={`Sent by SMS to +91 ${phone}`}>
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className="bg-surface text-center text-lg tracking-[0.5em]"
            />
          </Field>
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              className="text-brand hover:underline"
              onClick={() => {
                setStep('phone');
                setCode('');
                setError('');
              }}
            >
              Change number
            </button>
            <button
              type="button"
              className="text-brand hover:underline disabled:text-ink-muted disabled:no-underline"
              disabled={cooldown > 0 || busy}
              onClick={request}
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </button>
          </div>
        </>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? 'Please wait…' : step === 'phone' ? 'Send code' : 'Verify and continue'}
      </Button>
    </form>
  );
}

function SignupForm({ signupToken, onDone }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setError('');
        try {
          const r = await api('/auth/signup', {
            method: 'POST',
            body: {
              signupToken,
              firstName: f.get('firstName'),
              lastName: f.get('lastName') || undefined,
              email: f.get('email') || undefined,
              acceptTerms: f.get('acceptTerms') === 'on',
            },
          });
          onDone(r.user);
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="text-sm text-ink">Almost there. Tell us your name to create your account.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field id="firstName" label="First name">
          <Input
            id="firstName"
            name="firstName"
            required
            autoComplete="given-name"
            className="bg-surface"
          />
        </Field>
        <Field id="lastName" label="Last name">
          <Input id="lastName" name="lastName" autoComplete="family-name" className="bg-surface" />
        </Field>
      </div>
      <Field id="email" label="Email (optional)" hint="For receipts and order updates.">
        <Input id="email" name="email" type="email" autoComplete="email" className="bg-surface" />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="acceptTerms" required className="mt-1 size-4 accent-brand" />
        <span>
          I agree to the terms and consent to Sanwaar processing my details to fulfil orders and
          bookings.
        </span>
      </label>
      {error ? (
        <p className="text-sm text-danger-ink" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? 'Creating account…' : 'Create account'}
      </Button>
    </form>
  );
}

function EmailFlow({ onDone }) {
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    setInfo('');
    try {
      if (mode === 'login') {
        const r = await api('/auth/email/login', {
          method: 'POST',
          body: { email: f.email, password: f.password },
        });
        onDone(r.user);
      } else if (mode === 'register') {
        const r = await api('/auth/email/register', {
          method: 'POST',
          body: {
            email: f.email,
            password: f.password,
            firstName: f.firstName,
            lastName: f.lastName || undefined,
            acceptTerms: f.acceptTerms === 'on',
          },
        });
        setInfo(r.message);
      } else {
        await api('/auth/password/forgot', { method: 'POST', body: { email: f.email } });
        setInfo('If an account exists for this email, a reset link is on its way.');
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit} key={mode}>
      {mode === 'register' ? (
        <div className="grid grid-cols-2 gap-3">
          <Field id="r-first" label="First name">
            <Input
              id="r-first"
              name="firstName"
              required
              autoComplete="given-name"
              className="bg-surface"
            />
          </Field>
          <Field id="r-last" label="Last name">
            <Input id="r-last" name="lastName" autoComplete="family-name" className="bg-surface" />
          </Field>
        </div>
      ) : null}
      <Field id="email" label="Email">
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className="bg-surface"
        />
      </Field>
      {mode !== 'forgot' ? (
        <Field
          id="password"
          label="Password"
          hint={
            mode === 'register' ? 'At least 10 characters, with a letter and a number.' : undefined
          }
        >
          <Input
            id="password"
            name="password"
            type="password"
            required
            minLength={mode === 'register' ? 10 : 1}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            className="bg-surface"
          />
        </Field>
      ) : null}
      {mode === 'register' ? (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="acceptTerms" required className="mt-1 size-4 accent-brand" />
          <span>
            I agree to the terms and consent to Sanwaar processing my details to fulfil orders and
            bookings.
          </span>
        </label>
      ) : null}
      {error ? (
        <p className="text-sm text-danger-ink" role="alert">
          {error}
        </p>
      ) : null}
      {info ? (
        <p className="rounded-lg bg-emerald-tint p-3 text-sm text-emerald-ink" role="status">
          {info}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy
          ? 'Please wait…'
          : mode === 'login'
            ? 'Sign in'
            : mode === 'register'
              ? 'Create account'
              : 'Send reset link'}
      </Button>
      <div className="flex justify-between text-sm">
        {mode === 'login' ? (
          <>
            <button
              type="button"
              className="text-brand hover:underline"
              onClick={() => setMode('forgot')}
            >
              Forgot password?
            </button>
            <button
              type="button"
              className="text-brand hover:underline"
              onClick={() => setMode('register')}
            >
              Create an account
            </button>
          </>
        ) : (
          <button
            type="button"
            className="text-brand hover:underline"
            onClick={() => setMode('login')}
          >
            Back to sign in
          </button>
        )}
      </div>
    </form>
  );
}
