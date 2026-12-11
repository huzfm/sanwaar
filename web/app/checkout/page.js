import Link from 'next/link';
import { CheckoutView } from './checkout-view';

export const metadata = { title: 'Checkout', robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <nav aria-label="Checkout progress" className="mb-4 flex gap-2 text-sm text-ink-muted">
        <Link className="hover:underline" href="/cart">
          Your bag
        </Link>
        <span aria-hidden>/</span>
        <span aria-current="step">Checkout</span>
      </nav>
      <h1 className="font-serif text-3xl text-brand-deep">Checkout</h1>
      <CheckoutView />
    </div>
  );
}
