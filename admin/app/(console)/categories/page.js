'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction } from '@/components/admin/hooks';
import { DataTable } from '@/components/admin/data-table';
import { PageHeader } from '@/components/admin/page-header';
import { SimpleForm, fieldErrors } from '@/components/admin/simple-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const FIELDS = [
  { name: 'name', label: 'Name', required: true },
  { name: 'hsnCode', label: 'HSN code', hint: '4–8 digits; used on invoices', emptyAs: null },
  { name: 'sortOrder', label: 'Sort order', type: 'number' },
  { name: 'active', label: 'Visible to customers', type: 'checkbox', default: true },
];
const COLUMNS = [
  {
    id: 'name',
    header: 'Category',
    cell: (c) => (
      <div>
        <p className="font-medium">{c.name}</p>
        <p className="text-xs text-ink-muted">/{c.slug}</p>
      </div>
    ),
  },
  { id: 'hsn', header: 'HSN', cell: (c) => c.hsnCode ?? '—' },
  { id: 'sort', header: 'Order', cell: (c) => c.sortOrder },
  {
    id: 'active',
    header: 'Status',
    cell: (c) =>
      c.active ? (
        <Badge variant="approved">Visible</Badge>
      ) : (
        <Badge variant="pending">Hidden</Badge>
      ),
  },
];

export default function CategoriesPage() {
  const { data, isPending, error } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => api('/admin/categories'),
  });
  const [sel, setSel] = useState(null);
  const save = useAction(
    (body) =>
      sel?.id
        ? api(`/admin/categories/${sel.id}`, { method: 'PATCH', body })
        : api('/admin/categories', {
            method: 'POST',
            body: { ...body, hsnCode: body.hsnCode ?? undefined },
          }),
    { invalidate: ['admin-categories'], success: 'Category saved', onSuccess: () => setSel(null) },
  );
  return (
    <>
      <PageHeader title="Categories">
        <Button size="sm" onClick={() => setSel({})}>
          <Plus aria-hidden /> Add category
        </Button>
      </PageHeader>
      <DataTable
        columns={COLUMNS}
        rows={data}
        loading={isPending}
        error={error}
        onRowClick={setSel}
      />
      {sel ? (
        <Dialog open onOpenChange={(o) => !o && setSel(null)}>
          <DialogContent title={sel.id ? `Edit ${sel.name}` : 'Add a category'}>
            <SimpleForm
              initial={sel}
              fields={FIELDS}
              onSubmit={(v) => save.mutate(v)}
              submitting={save.isPending}
              errors={fieldErrors(save)}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
