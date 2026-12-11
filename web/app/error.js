'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function Error({ reset }) {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="font-serif text-2xl text-brand-deep">Something went wrong</h1>
      <p className="mt-2 text-ink-muted">
        Try loading this page again, or{' '}
        <Link className="text-brand underline" href="/support">
          contact support
        </Link>
        .
      </p>
      <Button className="mt-6" onClick={() => reset()}>
        Try again
      </Button>
    </div>
  );
}
