import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="font-serif text-6xl text-brand">404</p>
      <h1 className="mt-2 font-serif text-2xl text-brand-deep">We couldn’t find that page</h1>
      <p className="mt-2 text-ink-muted">It may have moved, or the piece is no longer listed.</p>
      <Button asChild className="mt-6">
        <Link href="/shop">Browse the collection</Link>
      </Button>
    </div>
  );
}
