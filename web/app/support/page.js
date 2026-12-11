import { Suspense } from 'react';
import { SupportForm } from './support-form';

export const metadata = {
  title: 'Help & support',
  description: 'Questions about an order, rental, fit or booking? Our team is here to help.',
};

export default function SupportPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-serif text-3xl text-brand-deep">How can we help?</h1>
      <p className="mt-1 text-ink-muted">
        Write to us about fit, delivery, rentals or bookings. We usually reply within a few hours.
      </p>
      <Suspense>
        <SupportForm />
      </Suspense>
    </div>
  );
}
