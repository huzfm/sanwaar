'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '@/lib/api';
import { formatPaise } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { SimpleForm, fieldErrors } from '@/components/admin/simple-form';
import { UploadInput } from '@/components/admin/upload-input';
import { Button } from '@/components/ui/button';

export default function ArtistProfile() {
  const { data: a } = useQuery({
    queryKey: ['artist-profile'],
    queryFn: () => api('/artist/profile'),
  });
  const [uploads, setUploads] = useState([]);
  const save = useAction((body) => api('/artist/profile', { method: 'PATCH', body }), {
    invalidate: ['artist-profile'],
    success: 'Profile saved',
    onSuccess: () => setUploads([]),
  });
  if (!a) return <div className="h-96 animate-pulse rounded-xl bg-muted" />;
  return (
    <>
      <PageHeader
        title={a.displayName}
        description="Name, services and prices are managed by Sanwaar. Contact your manager to change them."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <SimpleForm
            initial={a}
            fields={[
              { name: 'bio', label: 'About you', type: 'textarea' },
              { name: 'travelRadiusKm', label: 'Travel radius (km)', type: 'number' },
            ]}
            onSubmit={(v) => save.mutate(v)}
            submitting={save.isPending}
            errors={fieldErrors(save)}
          />
          <h2 className="mt-5 font-medium">Services</h2>
          <ul className="mt-1 divide-y divide-line text-sm">
            {a.services.map((s) => (
              <li key={s.id} className="flex justify-between py-1.5">
                <span>{s.name}</span>
                <span className="text-ink-muted">
                  {s.durationMinutes} min · {formatPaise(s.pricePaise)}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <h2 className="font-medium">Portfolio</h2>
          <ul className="mt-2 grid grid-cols-3 gap-2">
            {a.portfolio.map((p) => (
              <li key={p.url} className="relative aspect-4/5 overflow-hidden rounded-md bg-muted">
                <Image src={p.url} alt="" fill sizes="120px" className="object-cover" />
                <button
                  className="absolute top-1 right-1 rounded-full bg-surface/90 p-0.5"
                  aria-label="Remove photo"
                  onClick={() => save.mutate({ removePortfolioUrls: [p.url] })}
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <UploadInput
              purpose="ARTIST_PORTFOLIO"
              value={uploads}
              onChange={setUploads}
              max={10}
            />
          </div>
          {uploads.length ? (
            <Button
              size="sm"
              className="mt-2"
              onClick={() => save.mutate({ portfolioUploadIds: uploads.map((u) => u.id) })}
            >
              Add to portfolio
            </Button>
          ) : null}
        </section>
      </div>
    </>
  );
}
