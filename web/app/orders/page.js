import { AccountHeading } from '@/components/site/account-heading';
import { OrdersList } from './orders-list';

export const metadata = { title: 'Your orders', robots: { index: false } };

export default function OrdersPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <AccountHeading title="Your orders" current="/orders" />
      <OrdersList />
    </div>
  );
}
