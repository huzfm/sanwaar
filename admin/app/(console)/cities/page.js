'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { SimpleForm, fieldErrors } from '@/components/admin/simple-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';

const CITY_FIELDS = [
  { name: 'name', label: 'City', required: true },
  { name: 'state', label: 'State', required: true },
  {
    name: 'stateCode',
    label: 'GST state code',
    required: true,
    hint: 'Two digits, e.g. 01 for J&K',
  },
  { name: 'active', label: 'Open for orders', type: 'checkbox' },
];

export default function CitiesPage() {
  const { data: cities = [], isPending } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => api('/admin/cities'),
  });
  const [sel, setSel] = useState(null);
  const [open, setOpen] = useState(false);
  const create = useAction((body) => api('/admin/cities', { method: 'POST', body }), {
    invalidate: ['admin-cities'],
    success: 'City added',
    onSuccess: () => setOpen(false),
  });
  const active = sel ? cities.find((c) => c.id === sel) : null;
  return (
    <>
      <PageHeader
        title="Cities & service areas"
        description="Customers can order only to active pincodes. Delivery fees are set per pincode."
      >
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus aria-hidden /> Add city
            </Button>
          </DialogTrigger>
          <DialogContent title="Add a city">
            <SimpleForm
              fields={CITY_FIELDS}
              onSubmit={(v) => create.mutate(v)}
              submitting={create.isPending}
              errors={fieldErrors(create)}
            />
          </DialogContent>
        </Dialog>
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <ul className="space-y-2">
          {isPending ? (
            <li className="h-20 animate-pulse rounded-xl bg-muted" />
          ) : (
            cities.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => setSel(c.id)}
                  className={`w-full rounded-xl border bg-surface p-3 text-left text-sm ${sel === c.id ? 'border-brand ring-2 ring-brand/20' : 'border-line'}`}
                >
                  <span className="flex items-center justify-between">
                    <span className="font-medium">{c.name}</span>
                    {c.active ? (
                      <Badge variant="approved">Active</Badge>
                    ) : (
                      <Badge variant="pending">Inactive</Badge>
                    )}
                  </span>
                  <span className="text-xs text-ink-muted">
                    {c.state} · code {c.stateCode}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
        {active ? (
          <CityEditor key={active.id} city={active} />
        ) : (
          <p className="text-sm text-ink-muted">Select a city to manage its pincodes.</p>
        )}
      </div>
    </>
  );
}

function CityEditor({ city }) {
  const { data: areas = [] } = useQuery({
    queryKey: ['areas', city.id],
    queryFn: () => api(`/admin/cities/${city.id}/areas`),
  });
  const [bulk, setBulk] = useState('');
  const update = useAction((body) => api(`/admin/cities/${city.id}`, { method: 'PATCH', body }), {
    invalidate: ['admin-cities'],
    success: 'City saved',
  });
  const upsert = useAction(
    () => {
      // One per line: "pincode, area name, fee in rupees"
      const rows = bulk
        .split('\n')
        .map((l) => l.split(',').map((x) => x.trim()))
        .filter((r) => r[0]);
      return api(`/admin/cities/${city.id}/areas`, {
        method: 'PUT',
        body: {
          areas: rows.map(([pincode, name, fee]) => ({
            pincode,
            name: name || undefined,
            deliveryFeePaise: Math.round(Number(fee || 0) * 100),
            active: true,
          })),
        },
      });
    },
    { invalidate: ['areas'], success: 'Pincodes saved', onSuccess: () => setBulk('') },
  );
  const toggle = useAction(
    (a) => api(`/admin/areas/${a.id}`, { method: 'PATCH', body: { active: !a.active } }),
    { invalidate: ['areas'] },
  );
  const remove = useAction((a) => api(`/admin/areas/${a.id}`, { method: 'DELETE' }), {
    invalidate: ['areas'],
    success: 'Pincode removed',
  });
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-3 font-medium">{city.name}</h2>
        <SimpleForm
          initial={city}
          fields={CITY_FIELDS}
          onSubmit={(v) => update.mutate(v)}
          submitting={update.isPending}
          errors={fieldErrors(update)}
        />
      </section>
      <section className="rounded-xl border border-line bg-surface p-4 text-sm">
        <h2 className="font-medium">Pincodes ({areas.length})</h2>
        <ul className="mt-2 max-h-80 divide-y divide-line overflow-y-auto">
          {areas.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-1.5">
              <span className="w-20 font-mono">{a.pincode}</span>
              <span className="flex-1 text-ink-muted">
                {a.name ?? '—'} · fee {formatPaise(a.deliveryFeePaise)}
              </span>
              <Button size="xs" variant="ghost" onClick={() => toggle.mutate(a)}>
                {a.active ? 'Pause' : 'Activate'}
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                className="text-danger-ink"
                aria-label={`Remove ${a.pincode}`}
                onClick={() => remove.mutate(a)}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
        <label htmlFor="bulk" className="mt-4 block font-medium">
          Add or update pincodes
        </label>
        <Textarea
          id="bulk"
          className="mt-1 font-mono"
          placeholder={'190001, Lal Chowk, 0\n190008, Rajbagh, 99'}
          value={bulk}
          onChange={(e) => setBulk(e.target.value)}
        />
        <p className="mt-1 text-xs text-ink-muted">
          One per line: pincode, area name, delivery fee in rupees.
        </p>
        <Button
          size="sm"
          className="mt-2"
          disabled={!bulk.trim() || upsert.isPending}
          onClick={() => upsert.mutate()}
        >
          Save pincodes
        </Button>
      </section>
    </div>
  );
}
