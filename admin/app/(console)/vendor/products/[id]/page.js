'use client';

import { WorkspaceLoading, WorkspaceError } from '@/components/admin/request-state';

import Image from 'next/image';
import Link from 'next/link';
import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate, humanize } from '@/lib/format';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { StatusBadge } from '@/components/admin/status-badge';
import { UploadInput } from '@/components/admin/upload-input';
import { fieldErrors } from '@/components/admin/simple-form';
import { ProductForm } from '@/components/vendor/product-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';

export default function VendorProduct({ params }) {
  const { id } = use(params);
  const {
    data: p,
    isPending,
    refetch,
    error,
  } = useQuery({ queryKey: ['vendor-product', id], queryFn: () => api(`/vendor/products/${id}`) });
  const [pending, setPending] = useState([]);
  const inv = { invalidate: ['vendor-product', 'vendor-products'] };
  const save = useAction((body) => api(`/vendor/products/${id}`, { method: 'PATCH', body }), {
    ...inv,
    success: 'Saved',
  });
  const attach = useAction(
    () =>
      api(`/vendor/products/${id}/images`, {
        method: 'POST',
        body: { uploadIds: pending.map((x) => x.id) },
      }),
    { ...inv, success: 'Photos added', onSuccess: () => setPending([]) },
  );
  const removeImg = useAction(
    (imageId) => api(`/vendor/products/${id}/images/${imageId}`, { method: 'DELETE' }),
    inv,
  );
  const reorder = useAction(
    (imageIds) => api(`/vendor/products/${id}/images/order`, { method: 'PUT', body: { imageIds } }),
    inv,
  );
  const submit = useAction(() => api(`/vendor/products/${id}/submit`, { method: 'POST' }), {
    ...inv,
    success: 'Submitted for review',
  });
  const archive = useAction(() => api(`/vendor/products/${id}/archive`, { method: 'POST' }), {
    ...inv,
    success: 'Archived',
  });

  if (isPending) return <WorkspaceLoading label="this product" />;
  if (error) return <WorkspaceError label="this product" error={error} retry={refetch} />;

  const move = (i, d) => {
    const ids = p.images.map((x) => x.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    reorder.mutate(ids);
  };
  const editable = !['ARCHIVED', 'SUSPENDED'].includes(p.status);

  return (
    <>
      <Link href="/vendor/products" className="text-sm text-brand hover:underline">
        ← Products
      </Link>
      <PageHeader
        title={p.title}
        description={
          p.status === 'APPROVED'
            ? 'Live. Edits to price or photos go back for a quick review.'
            : undefined
        }
      >
        <StatusBadge status={p.status} />
        {['DRAFT', 'REJECTED'].includes(p.status) ? (
          <Button size="sm" onClick={() => submit.mutate()} disabled={submit.isPending}>
            Submit for review
          </Button>
        ) : null}
        {p.status !== 'ARCHIVED' ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => archive.mutate()}
            disabled={archive.isPending}
          >
            Archive
          </Button>
        ) : null}
      </PageHeader>
      {p.rejectionReason && ['REJECTED', 'DRAFT'].includes(p.status) ? (
        <p className="mb-4 rounded-xl bg-danger-tint p-3 text-sm text-danger-ink">
          Feedback from Sanwaar: {p.rejectionReason}
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="mb-3 font-medium">Details</h2>
          <ProductForm
            initial={p}
            onSubmit={(v) => save.mutate(v)}
            submitting={save.isPending}
            errors={fieldErrors(save)}
          />
        </section>
        <div className="space-y-5">
          <section className="rounded-xl border border-line bg-surface p-4 text-sm">
            <h2 className="font-medium">Photos</h2>
            <p className="text-xs text-ink-muted">
              Add at least 4 photos, each at least 600×600. No watermarks, logos, shop names or
              phone numbers. We strip photo metadata automatically.
            </p>
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {p.images.map((im, i) => (
                <li
                  key={im.id}
                  className="group relative aspect-4/5 overflow-hidden rounded-md border border-line bg-muted"
                >
                  <Image
                    src={im.url}
                    alt={`Photo ${i + 1}`}
                    fill
                    sizes="120px"
                    className="object-cover"
                  />
                  {editable ? (
                    <div className="absolute inset-x-0 bottom-0 flex justify-between bg-surface/90 p-0.5">
                      <button
                        className="p-1 disabled:opacity-30"
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                        aria-label="Move left"
                      >
                        <ArrowLeft className="size-3" />
                      </button>
                      <button
                        className="p-1 text-danger-ink"
                        onClick={() => removeImg.mutate(im.id)}
                        aria-label="Remove photo"
                      >
                        <Trash2 className="size-3" />
                      </button>
                      <button
                        className="p-1 disabled:opacity-30"
                        disabled={i === p.images.length - 1}
                        onClick={() => move(i, 1)}
                        aria-label="Move right"
                      >
                        <ArrowRight className="size-3" />
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            {editable && p.images.length < 10 ? (
              <div className="mt-3">
                <UploadInput
                  purpose="PRODUCT_IMAGE"
                  value={pending}
                  onChange={setPending}
                  max={10 - p.images.length}
                />
                {pending.length ? (
                  <Button
                    size="sm"
                    className="mt-2"
                    onClick={() => attach.mutate()}
                    disabled={attach.isPending}
                  >
                    Add {pending.length} photo{pending.length > 1 ? 's' : ''}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </section>
          <Inventory product={p} />
        </div>
      </div>
    </>
  );
}

function Inventory({ product: p }) {
  const [size, setSize] = useState('');
  const [qty, setQty] = useState('1');
  const inv = { invalidate: ['vendor-product', 'vendor-products'] };
  const add = useAction(
    () =>
      api(`/vendor/products/${p.id}/inventory`, {
        method: 'POST',
        body: { size, quantity: Number(qty) || 1 },
      }),
    { ...inv, success: 'Units added', onSuccess: () => setSize('') },
  );
  const retire = useAction(
    (u) =>
      api(`/vendor/products/${p.id}/inventory/${u.id}`, {
        method: 'PATCH',
        body: { status: u.status === 'RETIRED' ? 'AVAILABLE' : 'RETIRED' },
      }),
    inv,
  );
  return (
    <section className="rounded-xl border border-line bg-surface p-4 text-sm">
      <h2 className="font-medium">Units & availability</h2>
      <p className="text-xs text-ink-muted">
        One row per physical piece. Block dates when a piece is away for repairs or personal use.
      </p>
      <ul className="mt-2 divide-y divide-line">
        {p.inventory.map((u) => (
          <li key={u.id} className="py-2">
            <div className="flex items-center justify-between gap-2">
              <span>
                <span className="font-medium">Size {u.size}</span>{' '}
                <span className="text-xs text-ink-muted">{u.label ?? u.sku}</span>
              </span>
              <span className="flex items-center gap-1">
                <StatusBadge status={u.status === 'AVAILABLE' ? 'APPROVED' : u.status} />
                {['AVAILABLE', 'RETIRED'].includes(u.status) ? (
                  <Button size="xs" variant="ghost" onClick={() => retire.mutate(u)}>
                    {u.status === 'RETIRED' ? 'Restore' : 'Retire'}
                  </Button>
                ) : null}
                {p.mode !== 'BUY' && u.status === 'AVAILABLE' ? (
                  <BlockDates productId={p.id} unit={u} />
                ) : null}
              </span>
            </div>
            {u.blocks?.length ? (
              <ul className="mt-1 space-y-0.5 text-xs text-ink-muted">
                {u.blocks.map((b) => (
                  <BlockRow key={b.id} productId={p.id} unitId={u.id} b={b} />
                ))}
              </ul>
            ) : null}
          </li>
        ))}
        {!p.inventory.length ? (
          <li className="py-2 text-ink-muted">
            No units yet. Add at least one size before submitting.
          </li>
        ) : null}
      </ul>
      <div className="mt-3 flex items-end gap-2">
        <div className="flex-1">
          <label htmlFor="u-size" className="text-xs text-ink-muted">
            Size
          </label>
          <Input
            id="u-size"
            value={size}
            onChange={(e) => setSize(e.target.value)}
            placeholder="M, 40, Free…"
          />
        </div>
        <div className="w-20">
          <label htmlFor="u-qty" className="text-xs text-ink-muted">
            Qty
          </label>
          <Input
            id="u-qty"
            inputMode="numeric"
            value={qty}
            onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <Button size="sm" onClick={() => add.mutate()} disabled={!size || add.isPending}>
          <Plus aria-hidden /> Add
        </Button>
      </div>
    </section>
  );
}

function BlockRow({ productId, unitId, b }) {
  const unblock = useAction(
    () =>
      api(`/vendor/products/${productId}/inventory/${unitId}/blocks/${b.id}`, { method: 'DELETE' }),
    { invalidate: ['vendor-product'], success: 'Dates released' },
  );
  return (
    <li className="flex items-center gap-2">
      {formatDate(b.from)} – {formatDate(b.to)} ·{' '}
      {b.kind === 'RENTAL' ? 'Booked by a customer' : `Blocked${b.note ? `: ${b.note}` : ''}`}
      {b.kind === 'MAINTENANCE' ? (
        <button className="text-brand underline" onClick={() => unblock.mutate()}>
          Release
        </button>
      ) : null}
    </li>
  );
}

function BlockDates({ productId, unit }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const m = useAction(
    () =>
      api(`/vendor/products/${productId}/inventory/${unit.id}/blocks`, {
        method: 'POST',
        body: { from, to, note: note || undefined },
      }),
    { invalidate: ['vendor-product'], success: 'Dates blocked', onSuccess: () => setOpen(false) },
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="xs" variant="ghost">
          Block dates
        </Button>
      </DialogTrigger>
      <DialogContent
        title={`Block dates · size ${unit.size}`}
        description="Customers won't be able to rent this unit on these dates."
      >
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="b-from" className="text-sm">
              From
            </label>
            <Input id="b-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label htmlFor="b-to" className="text-sm">
              To
            </label>
            <Input id="b-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        <label htmlFor="b-note" className="mt-2 block text-sm">
          Note
        </label>
        <Input
          id="b-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={humanize('REPAIR')}
        />
        <Button
          className="mt-3 w-full"
          disabled={!from || !to || m.isPending}
          onClick={() => m.mutate()}
        >
          Block
        </Button>
      </DialogContent>
    </Dialog>
  );
}
