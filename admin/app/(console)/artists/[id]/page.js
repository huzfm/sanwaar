'use client';

import { WorkspaceLoading, WorkspaceError } from '@/components/admin/request-state';

import Link from 'next/link';
import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { ARTIST_TYPE_LABEL, formatPaise } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { SimpleForm, fieldErrors } from '@/components/admin/simple-form';
import { WeeklyHours } from '@/components/shared/weekly-hours';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const SERVICE_FIELDS = [
  { name: 'name', label: 'Service name', required: true },
  {
    name: 'type',
    label: 'Type',
    type: 'select',
    required: true,
    options: Object.entries(ARTIST_TYPE_LABEL),
  },
  { name: 'durationMinutes', label: 'Duration (minutes)', type: 'number', required: true },
  { name: 'pricePaise', label: 'Price (₹)', type: 'rupees', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'active', label: 'Bookable', type: 'checkbox', default: true },
];

export default function ArtistAdmin({ params }) {
  const { id } = use(params);
  const {
    data: a,
    isPending,
    refetch,
    error,
  } = useQuery({ queryKey: ['admin-artist', id], queryFn: () => api(`/admin/artists/${id}`) });
  const statement = useQuery({
    queryKey: ['artist-statement', id],
    queryFn: () => api(`/admin/artists/${id}/statement`),
  });
  const [svc, setSvc] = useState(null);
  const inv = ['admin-artist', 'admin-artists'];
  const update = useAction((body) => api(`/admin/artists/${id}`, { method: 'PATCH', body }), {
    invalidate: inv,
    success: 'Profile saved',
  });
  const saveSvc = useAction(
    (body) =>
      svc?.id
        ? api(`/admin/artists/${id}/services/${svc.id}`, {
            method: 'PATCH',
            body: { ...body, type: undefined },
          })
        : api(`/admin/artists/${id}/services`, { method: 'POST', body }),
    { invalidate: inv, success: 'Service saved', onSuccess: () => setSvc(null) },
  );
  const hours = useAction(
    (availability) =>
      api(`/admin/artists/${id}/availability`, { method: 'PUT', body: { availability } }),
    { invalidate: inv, success: 'Hours saved' },
  );
  const payout = useAction(() => api(`/admin/artists/${id}/payouts`, { method: 'POST' }), {
    invalidate: ['artist-statement', 'admin-payouts'],
    success: 'Payout created',
  });

  if (isPending) return <WorkspaceLoading label="this artist" />;
  if (error) return <WorkspaceError label="this artist" error={error} retry={refetch} />;

  return (
    <>
      <Link href="/artists" className="text-sm text-brand hover:underline">
        ← Artists
      </Link>
      <PageHeader
        title={a.displayName}
        description={`${ARTIST_TYPE_LABEL[a.type]} · ${a.city?.name} · ${a.user?.email ?? ''}`}
      >
        {a.active ? (
          <Badge variant="approved">Listed</Badge>
        ) : (
          <Badge variant="rejected">Hidden</Badge>
        )}
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="mb-3 font-medium">Profile</h2>
          <SimpleForm
            initial={a}
            fields={[
              { name: 'displayName', label: 'Display name', required: true },
              {
                name: 'type',
                label: 'Type',
                type: 'select',
                required: true,
                options: Object.entries(ARTIST_TYPE_LABEL),
              },
              { name: 'travelFeePaise', label: 'Travel fee (₹)', type: 'rupees' },
              {
                name: 'commissionBps',
                label: 'Commission % (blank = default)',
                type: 'percent',
                emptyAs: null,
              },
              { name: 'bufferMinutes', label: 'Buffer (min)', type: 'number' },
              { name: 'travelRadiusKm', label: 'Travel radius (km)', type: 'number' },
              {
                name: 'razorpayLinkedAccountId',
                label: 'Razorpay linked account',
                placeholder: 'acc_…',
                emptyAs: null,
              },
              { name: 'servicePincodes', label: 'Service pincodes', type: 'csv', wide: true },
              { name: 'bio', label: 'Bio', type: 'textarea' },
              { name: 'active', label: 'Listed on the website', type: 'checkbox' },
            ]}
            onSubmit={(v) => update.mutate(v)}
            submitting={update.isPending}
            errors={fieldErrors(update)}
          />
        </section>
        <div className="space-y-5">
          <section className="rounded-xl border border-line bg-surface p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-medium">Services</h2>
              <Button size="sm" variant="outline" onClick={() => setSvc({})}>
                <Plus aria-hidden /> Add
              </Button>
            </div>
            <ul className="divide-y divide-line text-sm">
              {a.services.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {s.name}{' '}
                    <span className="text-ink-muted">
                      · {s.durationMinutes} min · {formatPaise(s.pricePaise)}
                    </span>{' '}
                    {!s.active ? <Badge variant="rejected">Off</Badge> : null}
                  </span>
                  <Button size="xs" variant="ghost" onClick={() => setSvc(s)}>
                    Edit
                  </Button>
                </li>
              ))}
              {!a.services.length ? (
                <li className="py-2 text-ink-muted">
                  No services yet. Customers can&apos;t book until you add one.
                </li>
              ) : null}
            </ul>
          </section>
          <section className="rounded-xl border border-line bg-surface p-4">
            <h2 className="mb-2 font-medium">Working hours (IST)</h2>
            <WeeklyHours
              value={a.availability}
              onSave={(v) => hours.mutate(v)}
              saving={hours.isPending}
            />
          </section>
          <section className="rounded-xl border border-line bg-surface p-4 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-medium">Payable</h2>
              <span className="text-lg font-semibold">
                {formatPaise(statement.data?.totalPaise ?? 0, { exact: true })}
              </span>
            </div>
            <Button
              size="sm"
              className="mt-2"
              disabled={!statement.data?.totalPaise || payout.isPending}
              onClick={() => payout.mutate()}
            >
              Create payout
            </Button>
          </section>
        </div>
      </div>
      {svc ? (
        <Dialog open onOpenChange={(o) => !o && setSvc(null)}>
          <DialogContent title={svc.id ? 'Edit service' : 'Add a service'}>
            <SimpleForm
              initial={svc}
              fields={svc.id ? SERVICE_FIELDS.filter((f) => f.name !== 'type') : SERVICE_FIELDS}
              onSubmit={(v) => saveSvc.mutate(v)}
              submitting={saveSvc.isPending}
              errors={fieldErrors(saveSvc)}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
