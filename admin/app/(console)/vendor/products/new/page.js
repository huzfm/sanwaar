'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAction } from '@/components/admin/hooks';
import { PageHeader } from '@/components/admin/page-header';
import { fieldErrors } from '@/components/admin/simple-form';
import { ProductForm } from '@/components/vendor/product-form';

export default function NewProduct() {
  const router = useRouter();
  const create = useAction((body) => api('/vendor/products', { method: 'POST', body }), {
    invalidate: ['vendor-products'],
    success: 'Draft created. Now add photos and units.',
    onSuccess: (p) => router.replace(`/vendor/products/${p.id}`),
  });
  return (
    <>
      <PageHeader
        title="List a new piece"
        description="Prices are what customers pay; Sanwaar's commission is deducted from your payout."
      />
      <div className="rounded-xl border border-line bg-surface p-4">
        <ProductForm
          onSubmit={(v) => create.mutate(v)}
          submitting={create.isPending}
          errors={fieldErrors(create)}
        />
      </div>
    </>
  );
}
