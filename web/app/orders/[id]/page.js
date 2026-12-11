import { Suspense } from 'react';
import { OrderDetail } from './order-detail';

export const metadata = { title: 'Order details', robots: { index: false } };

export default function OrderPage({ params }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-blush" />}>
        <OrderParams params={params} />
      </Suspense>
    </div>
  );
}

async function OrderParams({ params }) {
  const { id } = await params;
  return <OrderDetail id={id} />;
}
