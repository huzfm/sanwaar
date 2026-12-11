import { ProductCardSkeleton } from '@/components/shop/product-card';
import { cn } from '@/lib/utils';

/** Grid shared by the shop results and their loading state. */
export const productGrid =
  'grid grid-cols-2 gap-x-[clamp(0.85rem,2vw,1.75rem)] gap-y-[clamp(2rem,3.5vw,3rem)] md:grid-cols-3 xl:grid-cols-4';

export function ProductGridSkeleton({ count = 8, className }) {
  return (
    <div className={cn(productGrid, className)} role="status" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}
