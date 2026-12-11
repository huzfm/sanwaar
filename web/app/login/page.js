import { Suspense } from 'react';
import { LoginFlow } from './login-flow';

export const metadata = { title: 'Sign in', robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-center font-serif text-3xl text-brand-deep">Welcome to Sanwaar</h1>
      <p className="mt-1 text-center text-ink-muted">
        Sign in to save favourites, book and track orders.
      </p>
      <Suspense>
        <LoginFlow />
      </Suspense>
    </div>
  );
}
