'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';

const FIELDS = [
  ['name', 'Full name', { autoComplete: 'name', required: true }],
  [
    'phone',
    'Mobile number',
    { autoComplete: 'tel-national', inputMode: 'numeric', required: true },
  ],
  ['line1', 'House, street', { autoComplete: 'address-line1', required: true }],
  ['line2', 'Area, locality', { autoComplete: 'address-line2' }],
  ['landmark', 'Landmark', {}],
  [
    'pincode',
    'Pincode',
    { autoComplete: 'postal-code', inputMode: 'numeric', maxLength: 6, required: true },
  ],
  ['city', 'City', { autoComplete: 'address-level2', required: true }],
  ['state', 'State', { autoComplete: 'address-level1', required: true }],
];

/** Create or edit an address. Checks serviceability of the pincode before saving. */
export function AddressForm({ initial, onSaved }) {
  const qc = useQueryClient();
  const [errors, setErrors] = useState({});
  const [area, setArea] = useState(null);
  const save = useMutation({
    mutationFn: (body) =>
      initial?.id
        ? api(`/addresses/${initial.id}`, { method: 'PATCH', body })
        : api('/addresses', { method: 'POST', body }),
    onSuccess: (a) => {
      qc.invalidateQueries({ queryKey: ['addresses'] });
      onSaved?.(a);
    },
    onError: (e) =>
      setErrors(Object.fromEntries((e.details ?? []).map((d) => [d.path, d.message])) || {}),
  });

  async function checkPincode(pin) {
    if (!/^[1-9]\d{5}$/.test(pin)) return setArea(null);
    try {
      setArea(await api(`/serviceability/${pin}`));
    } catch {
      setArea({ serviceable: false });
    }
  }

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        setErrors({});
        save.mutate({
          ...Object.fromEntries(
            Object.entries(f).filter(([k, v]) => k !== 'isDefault' && (v !== '' || initial?.id)),
          ),
          isDefault: f.isDefault === 'on',
        });
      }}
    >
      {FIELDS.map(([name, label, props]) => (
        <Field
          key={name}
          id={`addr-${name}`}
          label={label}
          error={errors[name]}
          className={name === 'line1' || name === 'line2' ? 'sm:col-span-2' : ''}
        >
          <Input
            id={`addr-${name}`}
            name={name}
            defaultValue={initial?.[name] ?? (name === 'state' ? 'Jammu and Kashmir' : '')}
            className="bg-surface"
            aria-invalid={Boolean(errors[name]) || undefined}
            onBlur={name === 'pincode' ? (e) => checkPincode(e.target.value) : undefined}
            {...props}
          />
        </Field>
      ))}
      {area ? (
        <p
          className={`sm:col-span-2 text-sm ${area.serviceable ? 'text-emerald-ink' : 'text-danger-ink'}`}
          role="status"
        >
          {area.serviceable
            ? `We deliver here (${area.city?.name ?? area.name ?? 'serviceable'}).`
            : 'Sorry, we do not deliver to this pincode yet.'}
        </p>
      ) : null}
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="isDefault"
          defaultChecked={initial?.isDefault}
          className="size-4 accent-brand"
        />{' '}
        Make this my default address
      </label>
      {errors._ ? <p className="text-sm text-danger-ink sm:col-span-2">{errors._}</p> : null}
      {save.isError && !save.error?.details ? (
        <p className="text-sm text-danger-ink sm:col-span-2" role="alert">
          {save.error.message}
        </p>
      ) : null}
      <Button type="submit" className="sm:col-span-2" disabled={save.isPending}>
        {save.isPending ? 'Saving…' : 'Save address'}
      </Button>
    </form>
  );
}
