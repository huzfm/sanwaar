'use client';

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';

export function FilterBar({ children }) {
  return <div className="mb-4 flex flex-wrap items-end gap-3">{children}</div>;
}

export function SelectFilter({ label, value, onChange, options, all = 'All' }) {
  const id = useId();
  return (
    <div className="min-w-40">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-ink-muted">
        {label}
      </label>
      <NativeSelect
        id={id}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || undefined)}
      >
        <option value="">{all}</option>
        {options.map((o) =>
          Array.isArray(o) ? (
            <option key={o[0]} value={o[0]}>
              {o[1]}
            </option>
          ) : (
            <option key={o} value={o}>
              {o.replace(/_/g, ' ').toLowerCase()}
            </option>
          ),
        )}
      </NativeSelect>
    </div>
  );
}

export function SearchFilter({ label = 'Search', value, onChange, placeholder }) {
  const id = useId();
  return (
    <form
      className="w-full min-w-0 sm:w-auto sm:min-w-56 sm:flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        onChange(new FormData(e.currentTarget).get('q')?.toString().trim() || undefined);
      }}
    >
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-ink-muted">
        {label}
      </label>
      <div className="flex gap-1.5">
        <Input
          id={id}
          name="q"
          defaultValue={value ?? ''}
          placeholder={placeholder ?? 'Type and press Enter'}
          className="bg-surface"
        />
        <Button
          type="submit"
          variant="outline"
          size="icon"
          aria-label={`Search by ${label.toLowerCase()}`}
        >
          <Search aria-hidden />
        </Button>
      </div>
    </form>
  );
}
