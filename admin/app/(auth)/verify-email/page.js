import { Suspense } from 'react';
import { TokenAction } from './token-action';

export const metadata = { title: 'Verify email' };

export default function VerifyEmailPage() {
  return (
    <div className="rounded-2xl border border-gold/40 bg-surface p-6 text-center shadow-soft">
      <h1 className="font-serif text-2xl text-brand-deep">Verify your email</h1>
      <Suspense>
        <TokenAction />
      </Suspense>
    </div>
  );
}
