import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { BadgeCheck, Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { getProduct, getProductReviews } from '@/lib/server-api';
import { CONDITION_LABEL, formatDate } from '@/lib/format';
import { Gallery } from './gallery';
import { PurchasePanel } from './purchase-panel';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return { title: 'Not found' };
  const description = p.description.slice(0, 155);
  return {
    title: p.title,
    description,
    alternates: { canonical: `/p/${p.slug}` },
    openGraph: {
      title: p.title,
      description,
      images: p.images?.[0]
        ? [{ url: p.images[0].url, width: p.images[0].width, height: p.images[0].height }]
        : [],
    },
  };
}

export default function ProductPage({ params }) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductView params={params} />
    </Suspense>
  );
}

async function ProductView({ params }) {
  const { slug } = await params;
  const [p, reviews] = await Promise.all([getProduct(slug), getProductReviews(slug)]);
  if (!p) notFound();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.title,
    description: p.description,
    image: p.images.map((i) => i.url),
    category: p.category?.name,
    color: p.color,
    brand: { '@type': 'Brand', name: 'Sanwaar' },
    ...(p.rating.count
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: p.rating.average,
            reviewCount: p.rating.count,
          },
        }
      : {}),
    ...(p.salePricePaise != null
      ? {
          offers: {
            '@type': 'Offer',
            priceCurrency: 'INR',
            price: p.salePricePaise / 100,
            availability: 'https://schema.org/InStock',
          },
        }
      : {}),
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
      {/* JSON-LD is built from server data and serialised with JSON.stringify (no HTML from users). */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-muted">
        <a href="/shop" className="hover:underline">
          Shop
        </a>
        {p.category ? (
          <>
            {' / '}
            <a href={`/shop?category=${p.category.slug}`} className="hover:underline">
              {p.category.name}
            </a>
          </>
        ) : null}
      </nav>
      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <Gallery images={p.images} title={p.title} />
        <div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="verified">
              <BadgeCheck aria-hidden /> Sanwaar Verified
            </Badge>
            <Badge variant="outline">{CONDITION_LABEL[p.condition]}</Badge>
            {p.city ? <Badge variant="progress">{p.city.name}</Badge> : null}
          </div>
          <h1 className="mt-3 font-serif text-3xl text-brand-deep sm:text-4xl">{p.title}</h1>
          {p.rating.count ? (
            <p className="mt-2 inline-flex items-center gap-1 text-sm text-ink-muted">
              <Star className="size-4 fill-marigold text-marigold" aria-hidden /> {p.rating.average}{' '}
              · {p.rating.count} review{p.rating.count === 1 ? '' : 's'}
            </p>
          ) : null}
          <PurchasePanel product={p} />
          <section className="mt-8 space-y-4 text-sm" aria-labelledby="details-h">
            <h2 id="details-h" className="font-serif text-xl text-brand-deep">
              Details
            </h2>
            <p className="leading-relaxed whitespace-pre-line text-ink">{p.description}</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {[
                ['Colour', p.color],
                ['Fabric', p.fabric],
                ['Work', p.work],
                ['For', p.gender],
                ['Occasions', p.occasions.join(', ')],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-ink-muted">{k}</dt>
                    <dd className="text-ink">{v}</dd>
                  </div>
                ))}
            </dl>
            {p.alterationRules ? (
              <div>
                <h3 className="font-medium text-ink">Alterations</h3>
                <p className="text-ink-muted">{p.alterationRules}</p>
              </div>
            ) : null}
          </section>
        </div>
      </div>

      <section className="mt-12" aria-labelledby="reviews-h">
        <h2 id="reviews-h" className="font-serif text-2xl text-brand-deep">
          Reviews
        </h2>
        {reviews.length ? (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-lg border border-line bg-surface p-4">
                <p className="flex items-center gap-1 text-sm" aria-label={`${r.rating} out of 5`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star
                      key={i}
                      className={`size-4 ${i < r.rating ? 'fill-marigold text-marigold' : 'text-line'}`}
                      aria-hidden
                    />
                  ))}
                </p>
                {r.title ? <p className="mt-2 font-medium">{r.title}</p> : null}
                {r.body ? <p className="mt-1 text-sm text-ink-muted">{r.body}</p> : null}
                <p className="mt-2 text-xs text-ink-muted">
                  {r.author} · {formatDate(r.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-muted">
            No reviews yet. Reviews come from verified orders only.
          </p>
        )}
      </section>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div
      className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-2"
      role="status"
      aria-label="Loading"
    >
      <div className="aspect-4/5 animate-pulse rounded-lg bg-blush" />
      <div className="space-y-3">
        <div className="h-8 w-3/4 animate-pulse rounded bg-blush" />
        <div className="h-5 w-1/3 animate-pulse rounded bg-blush" />
        <div className="h-40 animate-pulse rounded-lg bg-blush" />
      </div>
    </div>
  );
}
