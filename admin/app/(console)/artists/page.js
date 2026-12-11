'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { ARTIST_TYPE_LABEL } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SearchFilter } from '@/components/admin/filters';
import { SimpleForm, fieldErrors } from '@/components/admin/simple-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';

const COLUMNS = [
  {
    id: 'name',
    header: 'Artist',
    cell: (a) => (
      <div>
        <p className="font-medium">{a.displayName}</p>
        <p className="text-xs text-ink-muted">/{a.slug}</p>
      </div>
    ),
  },
  { id: 'type', header: 'Type', cell: (a) => ARTIST_TYPE_LABEL[a.type] },
  { id: 'city', header: 'City', cell: (a) => a.city?.name },
  { id: 'services', header: 'Services', cell: (a) => a._count?.services ?? '—' },
  { id: 'bookings', header: 'Bookings', cell: (a) => a._count?.bookings ?? '—' },
  {
    id: 'active',
    header: 'Listed',
    cell: (a) =>
      a.active ? (
        <Badge variant="approved">Active</Badge>
      ) : (
        <Badge variant="rejected">Hidden</Badge>
      ),
  },
];

export default function ArtistsPage() {
  const router = useRouter();
  const list = useList('admin-artists', '/admin/artists');
  const { data: cities = [] } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => api('/admin/cities'),
  });
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState(null);
  const create = useAction((body) => api('/admin/artists', { method: 'POST', body }), {
    invalidate: ['admin-artists'],
    onSuccess: (r) => {
      setOpen(false);
      setCreated(r);
    },
  });
  return (
    <>
      <PageHeader
        title="Artists"
        description="Makeup artists and hairstylists are created by Sanwaar and sign in to manage their schedule."
      >
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus aria-hidden /> Add artist
            </Button>
          </DialogTrigger>
          <DialogContent title="Add an artist" className="max-w-2xl">
            <SimpleForm
              fields={[
                { name: 'displayName', label: 'Display name', required: true },
                {
                  name: 'type',
                  label: 'Type',
                  type: 'select',
                  required: true,
                  options: Object.entries(ARTIST_TYPE_LABEL),
                },
                { name: 'firstName', label: 'First name', required: true },
                { name: 'lastName', label: 'Last name' },
                { name: 'email', label: 'Email (for sign-in)', type: 'email', required: true },
                { name: 'phone', label: 'Mobile', type: 'tel' },
                {
                  name: 'cityId',
                  label: 'City',
                  type: 'select',
                  required: true,
                  options: cities.map((c) => [c.id, c.name]),
                },
                { name: 'travelFeePaise', label: 'Travel fee (₹)', type: 'rupees' },
                { name: 'commissionBps', label: 'Commission % (blank = default)', type: 'percent' },
                { name: 'bufferMinutes', label: 'Buffer between bookings (min)', type: 'number' },
                {
                  name: 'servicePincodes',
                  label: 'Service pincodes',
                  type: 'csv',
                  wide: true,
                  placeholder: '190001, 190008',
                },
                { name: 'bio', label: 'Bio', type: 'textarea' },
              ]}
              onSubmit={(v) => create.mutate(v)}
              submitting={create.isPending}
              errors={fieldErrors(create)}
              submitLabel="Create artist"
            />
          </DialogContent>
        </Dialog>
      </PageHeader>
      <FilterBar>
        <SearchFilter
          label="Name"
          value={list.filters.q}
          onChange={(v) => list.setFilter('q', v)}
        />
      </FilterBar>
      <DataTable
        columns={COLUMNS}
        rows={list.rows}
        loading={list.loading}
        error={list.error}
        onRetry={list.refetch}
        meta={list.meta}
        onPage={list.setPage}
        onRowClick={(a) => router.push(`/artists/${a.id}`)}
      />
      {created ? (
        <Dialog open onOpenChange={(o) => !o && setCreated(null)}>
          <DialogContent
            title="Artist created"
            description="Share the one-time password privately; it is shown only once."
          >
            <code className="block rounded-lg border border-gold bg-muted p-3 font-mono text-lg select-all">
              {created.temporaryPassword}
            </code>
            <Button
              className="mt-4 w-full"
              onClick={() => router.push(`/artists/${created.artist.id}`)}
            >
              Add services and hours
            </Button>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
