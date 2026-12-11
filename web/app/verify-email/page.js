import { Suspense } from 'react';
import { TokenAction } from './token-action';

export const metadata = { title: 'Verify email', robots: { index: false } };

export default function VerifyEmailPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="font-serif text-3xl text-brand-deep">Verify your email</h1>
      <Suspense>
        <TokenAction />
      </Suspense>
    </div>
  );
}
