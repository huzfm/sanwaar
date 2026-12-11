'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { ProductCard, ProductCardSkeleton } from '@/components/shop/product-card';
import { EmptyState } from '@/components/site/empty-state';

export function WishlistView() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['wishlist'],
    queryFn: () => api('/wishlist?limit=60'),
  });
  if (isPending)
    return (
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    );
  if (isError)
    return (
      <EmptyState
        className="mt-6"
        title="We couldn't load your wishlist"
        action={<Button onClick={() => refetch()}>Try again</Button>}
      />
    );
  const items = data.map((w) => w.product ?? w).filter(Boolean);
  if (!items.length)
    return (
      <EmptyState
        className="mt-6"
        icon={Heart}
        title="Nothing saved yet"
        action={
          <Button asChild>
            <Link href="/shop">Browse the collection</Link>
          </Button>
        }
      >
        Tap the heart on any piece to save it here.
      </EmptyState>
    );
  return (
    <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
