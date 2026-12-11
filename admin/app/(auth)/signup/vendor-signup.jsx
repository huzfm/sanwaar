'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { NativeSelect } from '@/components/ui/native-select';

/** Vendor self-signup. Accounts stay pending until an admin approves them and their KYC. */
export function VendorSignup() {
  const { data: cities = [] } = useQuery({
    queryKey: ['cities-public'],
    queryFn: () => api('/cities'),
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  if (done)
    return (
      <div className="rounded-2xl border border-gold/40 bg-surface p-6 text-center shadow-soft">
        <h1 className="font-serif text-2xl text-brand-deep">Thank you!</h1>
        <p className="mt-2 text-sm text-ink">{done}</p>
        <p className="mt-2 text-sm text-ink-muted">
          Verify your email, then sign in to complete KYC. Our team reviews new partners within two
          working days.
        </p>
        <Button asChild className="mt-4">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );

  return (
    <form
      className="space-y-4 rounded-2xl border border-gold/40 bg-surface p-6 shadow-soft"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        setBusy(true);
        setErrors({});
        setError('');
        try {
          const r = await api('/staff-auth/vendor/signup', {
            method: 'POST',
            body: {
              businessName: f.businessName,
              contactName: f.contactName,
              email: f.email,
              phone: f.phone,
              password: f.password,
              cityId: f.cityId,
              address: {
                line1: f.line1,
                line2: f.line2 || undefined,
                city: f.city,
                state: f.state,
                pincode: f.pincode,
              },
              acceptTerms: f.acceptTerms === 'on',
            },
          });
          setDone(r?.message ?? 'Your application has been received.');
        } catch (err) {
          setErrors(
            Object.fromEntries(
              (err.details ?? []).map((d) => [d.path.replace(/^address\./, ''), d.message]),
            ),
          );
          if (!err.details) setError(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <h1 className="font-serif text-2xl text-brand-deep">Become a Sanwaar partner</h1>
        <p className="text-sm text-ink-muted">
          List your bridal wear to sell or rent. Customers buy from Sanwaar; we handle delivery,
          payments and support.
        </p>
      </div>
      <Field id="businessName" label="Business name" error={errors.businessName}>
        <Input id="businessName" name="businessName" required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="contactName" label="Your name" error={errors.contactName}>
          <Input id="contactName" name="contactName" required autoComplete="name" />
        </Field>
        <Field id="phone" label="Mobile" error={errors.phone}>
          <Input id="phone" name="phone" type="tel" required autoComplete="tel-national" />
        </Field>
      </div>
      <Field id="email" label="Email" error={errors.email}>
        <Input id="email" name="email" type="email" required autoComplete="email" />
      </Field>
      <Field
        id="password"
        label="Password"
        error={errors.password}
        hint="At least 10 characters, with a letter and a number."
      >
        <Input
          id="password"
          name="password"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
        />
      </Field>
      <Field id="cityId" label="City" error={errors.cityId}>
        <NativeSelect id="cityId" name="cityId" required defaultValue="">
          <option value="" disabled>
            Select a city
          </option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field id="line1" label="Shop / warehouse address" error={errors.line1}>
        <Input id="line1" name="line1" required autoComplete="address-line1" />
      </Field>
      <Field id="line2" label="Area" error={errors.line2}>
        <Input id="line2" name="line2" autoComplete="address-line2" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="city" label="Town" error={errors.city}>
          <Input id="city" name="city" required />
        </Field>
        <Field id="state" label="State" error={errors.state}>
          <Input id="state" name="state" required defaultValue="Jammu and Kashmir" />
        </Field>
        <Field id="pincode" label="Pincode" error={errors.pincode}>
          <Input id="pincode" name="pincode" required inputMode="numeric" maxLength={6} />
        </Field>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="acceptTerms" required className="mt-1 size-4 accent-brand" />
        <span>
          I agree to the partner terms, including that customers deal only with Sanwaar and my
          business details are kept private.
        </span>
      </label>
      {error ? (
        <p className="text-sm text-danger-ink" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? 'Submitting…' : 'Apply'}
      </Button>
      <p className="text-center text-sm text-ink-muted">
        Already a partner?{' '}
        <Link href="/login" className="text-brand underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </form>
  );
}
