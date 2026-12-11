'use client';

import { Fragment, useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';
import { Field } from '@/components/ui/field';

/**
 * Declarative form for admin CRUD. Field types: text, email, tel, number, rupees, percent,
 * textarea, select, checkbox, csv. Values are converted (rupees → paise, percent → bps) before submit.
 * @param {{ fields: any[], initial?: any, onSubmit: (v:any)=>void, submitting?: boolean, errors?: Record<string,string>, submitLabel?: string }} p
 */
export function SimpleForm({
  fields,
  initial = {},
  onSubmit,
  submitting,
  errors = {},
  submitLabel = 'Save',
}) {
  const formId = useId();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const out = {};
        for (const f of fields) {
          const raw =
            f.type === 'checkbox'
              ? fd.get(f.name) === 'on'
              : (fd.get(f.name)?.toString().trim() ?? '');
          if (f.type === 'checkbox') out[f.name] = raw;
          else if (raw === '') out[f.name] = f.emptyAs;
          else if (f.type === 'number') out[f.name] = Number(raw);
          else if (f.type === 'rupees') out[f.name] = Math.round(Number(raw) * 100);
          else if (f.type === 'percent') out[f.name] = Math.round(Number(raw) * 100);
          else if (f.type === 'csv') out[f.name] = raw.split(/[\s,]+/).filter(Boolean);
          else out[f.name] = raw;
        }
        onSubmit(Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)));
      }}
    >
      {fields.map((f) => {
        const id = `${formId}-${f.name}`;
        const init = initial[f.name];
        const def =
          f.type === 'rupees' || f.type === 'percent'
            ? init != null
              ? init / 100
              : ''
            : f.type === 'csv'
              ? (init ?? []).join(', ')
              : (init ?? f.default ?? '');
        const common = {
          id,
          name: f.name,
          required: f.required,
          'aria-invalid': Boolean(errors[f.name]) || undefined,
        };
        return (
          <Fragment key={f.name}>
            {f.section && (
              <h3 className="border-b border-line pb-2 pt-3 font-sans text-sm font-semibold sm:col-span-2">
                {f.section}
              </h3>
            )}
            {f.type === 'checkbox' ? (
              <label key={f.name} className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  name={f.name}
                  defaultChecked={init ?? f.default ?? false}
                  className="size-4 accent-brand"
                />{' '}
                {f.label}
              </label>
            ) : (
              <Field
                key={f.name}
                id={id}
                label={f.required ? `${f.label} (required)` : f.label}
                error={errors[f.name]}
                hint={f.hint}
                className={f.wide || f.type === 'textarea' ? 'sm:col-span-2' : ''}
              >
                {f.type === 'textarea' ? (
                  <Textarea {...common} defaultValue={def} />
                ) : f.type === 'select' ? (
                  <NativeSelect {...common} defaultValue={def}>
                    {!f.required ? <option value="">—</option> : null}
                    {f.options.map((o) =>
                      Array.isArray(o) ? (
                        <option key={o[0]} value={o[0]}>
                          {o[1]}
                        </option>
                      ) : (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ),
                    )}
                  </NativeSelect>
                ) : (
                  <Input
                    {...common}
                    type={
                      ['email', 'tel', 'date', 'datetime-local'].includes(f.type) ? f.type : 'text'
                    }
                    inputMode={
                      ['number', 'rupees', 'percent'].includes(f.type) ? 'decimal' : undefined
                    }
                    defaultValue={def}
                    placeholder={f.placeholder}
                  />
                )}
              </Field>
            )}
          </Fragment>
        );
      })}
      <Button type="submit" className="w-fit sm:col-span-2" disabled={submitting}>
        {submitting ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
}

export const fieldErrors = (mutation) =>
  Object.fromEntries((mutation.error?.details ?? []).map((d) => [d.path, d.message]));
