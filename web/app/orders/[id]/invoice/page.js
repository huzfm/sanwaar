import { Suspense } from 'react';
import { InvoiceView } from './invoice-view';

export const metadata = { title: 'Invoice', robots: { index: false } };

export default function InvoicePage({ params }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-blush" />}>
        <Inner params={params} />
      </Suspense>
    </div>
  );
}

async function Inner({ params }) {
  const { id } = await params;
  return <InvoiceView id={id} />;
}
