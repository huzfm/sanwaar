import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, BadgeCheck, Star } from 'lucide-react';
import { CONDITION_LABEL, formatPaise, MODE_LABEL } from '@/lib/format';
import { cn } from '@/lib/utils';

const sizes = '(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 48vw';

export function ProductCard({ product, priority = false }) {
  const img = product.images?.[0];
  const alt = product.images?.[1];
  const meta = [product.category?.name, product.city?.name].filter(Boolean).join(' · ');
  return (
    <Link
      href={`/p/${product.slug}`}
      className="group block rounded-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="relative aspect-3/4 overflow-hidden rounded-xs bg-blush shadow-[0_18px_40px_-32px_rgb(55_39_28/0.6)] transition-shadow duration-500 group-hover:shadow-[0_30px_60px_-32px_rgb(55_39_28/0.7)]">
        {img ? (
          <>
            <Image
              src={img.url}
              alt=""
              fill
              sizes={sizes}
              priority={priority}
              className={cn(
                'object-cover transition-all duration-[1.1s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]',
                alt && 'group-hover:opacity-0',
              )}
            />
            {alt ? (
              <Image
                src={alt.url}
                alt=""
                fill
                sizes={sizes}
                className="scale-[1.05] object-cover opacity-0 transition-all duration-[1.1s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-100 group-hover:opacity-100"
              />
            ) : null}
          </>
        ) : (
          <span className="absolute inset-0 grid place-items-center text-xs text-ink-muted">
            Photo unavailable
          </span>
        )}

        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <span className="rounded-full bg-ivory/90 px-2.5 py-1 text-[0.62rem] font-[650] tracking-[0.12em] text-brand-deep uppercase backdrop-blur">
            {MODE_LABEL[product.mode]}
          </span>
          {product.condition && product.condition !== 'NEW' ? (
            <span className="rounded-full bg-brand-deep/75 px-2.5 py-1 text-[0.62rem] font-[650] tracking-[0.12em] text-ivory uppercase backdrop-blur">
              {CONDITION_LABEL[product.condition]}
            </span>
          ) : null}
        </div>

        <span className="absolute right-3 bottom-3 grid size-10 translate-y-3 place-items-center rounded-full bg-ivory text-brand-deep opacity-0 shadow-soft transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <ArrowUpRight
            className="size-4 stroke-[1.6] transition-transform duration-500 group-hover:rotate-45"
            aria-hidden
          />
        </span>
      </div>

      <div className="mt-3.5 px-0.5">
        {meta ? (
          <p className="flex items-center gap-1.5 text-[0.68rem] font-[650] tracking-[0.12em] text-gold-ink uppercase">
            {meta}
            {product.verified ? (
              <BadgeCheck className="size-3.5 text-emerald-ink" aria-label="Verified" />
            ) : null}
          </p>
        ) : null}
        <div className="mt-1 flex items-start justify-between gap-3">
          <h3 className="line-clamp-2 font-serif text-[1.12rem] leading-snug text-ink transition-colors group-hover:text-brand">
            {product.title}
          </h3>
          {product.rating?.count ? (
            <span className="mt-1 inline-flex shrink-0 items-center gap-1 text-xs text-ink-muted">
              <Star className="size-3.5 fill-marigold text-marigold" aria-hidden />
              {product.rating.average}
              <span className="sr-only">out of 5 from {product.rating.count} reviews</span>
            </span>
          ) : null}
        </div>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-ink-muted">
          {product.rentPricePaise != null ? (
            <span>
              <span className="font-semibold text-ink">{formatPaise(product.rentPricePaise)}</span>{' '}
              rent · {product.rentPeriodDays}d
            </span>
          ) : null}
          {product.salePricePaise != null ? (
            <span>
              <span className="font-semibold text-ink">{formatPaise(product.salePricePaise)}</span>{' '}
              to buy
            </span>
          ) : null}
        </p>
      </div>
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden>
      <div className="aspect-3/4 animate-pulse rounded-xs bg-blush" />
      <div className="mt-3.5 h-2.5 w-1/3 animate-pulse rounded bg-blush" />
      <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-blush" />
      <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-blush" />
    </div>
  );
}
