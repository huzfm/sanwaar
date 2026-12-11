'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, KeyRound, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime, humanize } from '@/lib/format';
import { useAction, useList } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/admin/filters';
import { StatusBadge } from '@/components/admin/status-badge';
import { SimpleForm, fieldErrors } from '@/components/admin/simple-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';

const COLUMNS = [
  {
    id: 'name',
    header: 'Name',
    cell: (u) => (
      <div>
        <p className="font-medium">{[u.firstName, u.lastName].filter(Boolean).join(' ')}</p>
        <p className="text-xs text-ink-muted">
          {u.email} {u.phone ? `· ${u.phone}` : ''}
        </p>
      </div>
    ),
  },
  { id: 'role', header: 'Role', cell: (u) => <Badge variant="info">{humanize(u.role)}</Badge> },
  {
    id: 'status',
    header: 'Status',
    cell: (u) => <StatusBadge status={u.status === 'ACTIVE' ? 'APPROVED' : u.status} />,
  },
  {
    id: '2fa',
    header: '2FA',
    cell: (u) =>
      u.totpEnabled ? (
        'On'
      ) : ['ADMIN', 'MANAGER', 'SUPER_ADMIN'].includes(u.role) ? (
        <span className="text-danger-ink">Pending</span>
      ) : (
        '—'
      ),
  },
  {
    id: 'last',
    header: 'Last sign-in',
    cell: (u) => <span className="text-ink-muted">{formatDateTime(u.lastLoginAt)}</span>,
  },
];

export default function StaffPage() {
  const list = useList('admin-staff', '/admin/staff');
  const { data: roles = [] } = useQuery({
    queryKey: ['staff-roles'],
    queryFn: () => api('/admin/staff/roles'),
  });
  const [sel, setSel] = useState(null);
  const [secret, setSecret] = useState(null);
  const [open, setOpen] = useState(false);
  const creatable = roles.filter((r) => r !== 'ARTIST'); // artists are created from the Artists page with their profile
  const create = useAction((body) => api('/admin/staff', { method: 'POST', body }), {
    invalidate: ['admin-staff'],
    onSuccess: (r) => {
      setOpen(false);
      setSecret({ email: r.user.email, password: r.temporaryPassword });
    },
  });
  return (
    <>
      <PageHeader
        title="Staff"
        description="Create accounts with a one-time password. Admins and managers must set up two-step verification on first sign-in."
      >
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus aria-hidden /> Add staff
            </Button>
          </DialogTrigger>
          <DialogContent title="Add a staff member">
            <SimpleForm
              fields={[
                {
                  name: 'role',
                  label: 'Role',
                  type: 'select',
                  required: true,
                  options: creatable.map((r) => [r, humanize(r)]),
                },
                { name: 'email', label: 'Work email', type: 'email', required: true },
                { name: 'firstName', label: 'First name', required: true },
                { name: 'lastName', label: 'Last name' },
                {
                  name: 'phone',
                  label: 'Mobile',
                  type: 'tel',
                  hint: 'Required for delivery executives (OTP sign-in).',
                },
              ]}
              onSubmit={(v) => create.mutate(v)}
              submitting={create.isPending}
              errors={fieldErrors(create)}
              submitLabel="Create account"
            />
          </DialogContent>
        </Dialog>
      </PageHeader>
      <FilterBar>
        <SelectFilter
          label="Role"
          value={list.filters.role}
          onChange={(v) => list.setFilter('role', v)}
          options={roles}
        />
        <SelectFilter
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={['ACTIVE', 'SUSPENDED', 'DEACTIVATED']}
        />
        <SearchFilter
          label="Name or email"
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
        onRowClick={setSel}
      />
      {sel ? (
        <StaffDialog u={sel} roles={creatable} onClose={() => setSel(null)} onSecret={setSecret} />
      ) : null}
      {secret ? <SecretDialog secret={secret} onClose={() => setSecret(null)} /> : null}
    </>
  );
}

function StaffDialog({ u, roles, onClose, onSecret }) {
  const inv = ['admin-staff'];
  const update = useAction((body) => api(`/admin/staff/${u.id}`, { method: 'PATCH', body }), {
    invalidate: inv,
    success: 'Saved',
    onSuccess: onClose,
  });
  const reset = useAction(() => api(`/admin/staff/${u.id}/reset-password`, { method: 'POST' }), {
    invalidate: inv,
    onSuccess: (r) => {
      onClose();
      onSecret({ email: u.email, password: r.temporaryPassword });
    },
  });
  const resetTotp = useAction(() => api(`/admin/staff/${u.id}/reset-totp`, { method: 'POST' }), {
    invalidate: inv,
    success: 'Two-step verification reset. They will enrol again at next sign-in.',
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={[u.firstName, u.lastName].filter(Boolean).join(' ')}
        description={`${u.email} · ${humanize(u.role)}`}
      >
        <SimpleForm
          initial={u}
          fields={[
            { name: 'firstName', label: 'First name', required: true },
            { name: 'lastName', label: 'Last name' },
            { name: 'phone', label: 'Mobile', type: 'tel' },
            ...(roles.includes(u.role) && u.role !== 'ARTIST'
              ? [
                  {
                    name: 'role',
                    label: 'Role',
                    type: 'select',
                    required: true,
                    options: roles.map((r) => [r, humanize(r)]),
                  },
                ]
              : []),
            {
              name: 'status',
              label: 'Status',
              type: 'select',
              required: true,
              options: [
                ['ACTIVE', 'Active'],
                ['SUSPENDED', 'Suspended'],
                ['DEACTIVATED', 'Deactivated'],
              ],
            },
          ]}
          onSubmit={(v) => update.mutate(v)}
          submitting={update.isPending}
          errors={fieldErrors(update)}
        />
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Button
            size="sm"
            variant="outline"
            onClick={() => reset.mutate()}
            disabled={reset.isPending}
          >
            <KeyRound aria-hidden /> Reset password
          </Button>
          {u.totpEnabled ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => resetTotp.mutate()}
              disabled={resetTotp.isPending}
            >
              Reset 2FA
            </Button>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-ink-muted">
          Resets and status changes sign the person out everywhere and are audited.
        </p>
      </DialogContent>
    </Dialog>
  );
}

function SecretDialog({ secret, onClose }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="One-time password"
        description="Share it privately. It is shown only once and must be changed at first sign-in."
      >
        <p className="text-sm">{secret.email}</p>
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-gold bg-muted p-3">
          <code className="flex-1 font-mono text-lg select-all">{secret.password}</code>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Copy"
            onClick={() =>
              navigator.clipboard.writeText(secret.password).then(() => toast.success('Copied'))
            }
          >
            <Copy />
          </Button>
        </div>
        <Button className="mt-4 w-full" onClick={onClose}>
          Done
        </Button>
      </DialogContent>
    </Dialog>
  );
}
