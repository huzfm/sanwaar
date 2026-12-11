import { AccountHeading } from '@/components/site/account-heading';
import { Suspense } from 'react';
import { BookingsList } from './bookings-list';

export const metadata = { title: 'Your bookings', robots: { index: false } };

export default function BookingsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <AccountHeading title="Your bookings" current="/bookings" />
      <Suspense>
        <BookingsList />
      </Suspense>
    </div>
  );
}
