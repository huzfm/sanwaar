import { CartView } from './cart-view';

export const metadata = { title: 'Your bag', robots: { index: false } };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-serif text-3xl text-brand-deep">Your bag</h1>
      <CartView />
    </div>
  );
}
