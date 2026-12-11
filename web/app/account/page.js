import { AccountHeading } from '@/components/site/account-heading';
import { AccountView } from './account-view';

export const metadata = { title: 'Your account', robots: { index: false } };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <AccountHeading title="Your account" current="/account" />
      <AccountView />
    </div>
  );
}
