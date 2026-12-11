import { AccountHeading } from '@/components/site/account-heading';
import { WishlistView } from './wishlist-view';

export const metadata = { title: 'Wishlist', robots: { index: false } };

export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <AccountHeading title="Your wishlist" current="/wishlist" />
      <WishlistView />
    </div>
  );
}
