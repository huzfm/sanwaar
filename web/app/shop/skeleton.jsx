import { ProductCardSkeleton } from '@/components/shop/product-card';

export function ProductGridSkeleton({ count = 8 }) {
  return (
    <div
      className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
      role="status"
      aria-label="Loading products"
    >
      {Array.from({ length: count }, (_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}
