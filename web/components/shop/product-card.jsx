import Image from 'next/image';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { formatPaise, MODE_LABEL } from '@/lib/format';

export function ProductCard({ product, priority = false }) {
  const img = product.images?.[0];
  return (
    <Link
      href={`/p/${product.slug}`}
      className="group block focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="relative aspect-4/5 overflow-hidden bg-blush">
        {img ? (
          <Image
            src={img.url}
            alt=""
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            priority={priority}
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-xs text-ink-muted">
            Photo unavailable
          </span>
        )}
      </div>
      <div className="mt-2 px-0.5">
        <p className="mb-1 text-xs text-ink-muted">{MODE_LABEL[product.mode]} · Verified</p>
        <h3 className="line-clamp-2 font-serif text-lg text-ink group-hover:text-brand-deep">
          {product.title}
        </h3>
        <p className="mt-0.5 text-sm text-ink-muted">
          {product.rentPricePaise != null ? (
            <>
              <span className="font-semibold text-ink">{formatPaise(product.rentPricePaise)}</span>{' '}
              rent / {product.rentPeriodDays} days
            </>
          ) : null}
          {product.rentPricePaise != null && product.salePricePaise != null ? ' · ' : null}
          {product.salePricePaise != null ? (
            <>
              <span className="font-semibold text-ink">{formatPaise(product.salePricePaise)}</span>{' '}
              to buy
            </>
          ) : null}
        </p>
        {product.rating?.count ? (
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-muted">
            <Star className="size-3.5 fill-marigold text-marigold" aria-hidden />{' '}
            {product.rating.average} ({product.rating.count})
          </p>
        ) : null}
      </div>
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden>
      <div className="aspect-4/5 animate-pulse bg-blush" />
      <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-blush" />
      <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-blush" />
    </div>
  );
}
