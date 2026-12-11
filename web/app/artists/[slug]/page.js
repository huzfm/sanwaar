import { Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Star } from 'lucide-react';
import { getArtist, getArtistReviews } from '@/lib/server-api';
import { ARTIST_TYPE_LABEL, formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { BookingPanel } from './booking-panel';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const a = await getArtist(slug);
  if (!a) return { title: 'Not found' };
  return {
    title: `${a.displayName} — ${ARTIST_TYPE_LABEL[a.type]}`,
    description: (a.bio ?? `${ARTIST_TYPE_LABEL[a.type]} in ${a.city?.name}`).slice(0, 155),
    alternates: { canonical: `/artists/${a.slug}` },
    openGraph: { images: a.portfolio?.[0] ? [a.portfolio[0].url] : [] },
  };
}

export default function ArtistPage({ params }) {
  return (
    <Suspense
      fallback={<div className="mx-auto mt-10 h-96 max-w-6xl animate-pulse rounded-lg bg-blush" />}
    >
      <ArtistView params={params} />
    </Suspense>
  );
}

async function ArtistView({ params }) {
  const { slug } = await params;
  const [a, reviews] = await Promise.all([getArtist(slug), getArtistReviews(slug)]);
  if (!a) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-muted">
        <Link href="/artists" className="hover:underline">
          Makeup &amp; hair artists
        </Link>{' '}
        / {a.displayName}
      </nav>
      <div className="grid gap-8 lg:grid-cols-[1fr_400px]">
        <div>
          <Badge variant="progress">{ARTIST_TYPE_LABEL[a.type]}</Badge>
          <h1 className="mt-2 font-serif text-4xl text-brand-deep">{a.displayName}</h1>
          <p className="mt-1 text-ink-muted">
            {a.city?.name}
            {a.rating.count ? (
              <span className="ml-2 inline-flex items-center gap-1">
                <Star className="size-4 fill-marigold text-marigold" aria-hidden />{' '}
                {a.rating.average} ({a.rating.count})
              </span>
            ) : null}
          </p>
          {a.services.length > 0 && (
            <a
              href="#book-h"
              className="mt-4 inline-flex rounded-md bg-brand px-4 py-2 text-sm text-white lg:hidden"
            >
              Choose a service
            </a>
          )}
          {a.bio ? <p className="mt-4 max-w-prose leading-relaxed">{a.bio}</p> : null}
          {a.portfolio.length ? (
            <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Portfolio">
              {a.portfolio.map((p, i) => (
                <li key={i} className="relative aspect-4/5 overflow-hidden rounded-lg bg-teal-tint">
                  <Image
                    src={p.url}
                    alt={`${a.displayName} portfolio ${i + 1}`}
                    fill
                    sizes="(min-width: 640px) 33vw, 50vw"
                    className="object-cover"
                  />
                </li>
              ))}
            </ul>
          ) : null}
          <section className="mt-10" aria-labelledby="rv-h">
            <h2 id="rv-h" className="font-serif text-2xl text-brand-deep">
              Reviews
            </h2>
            {reviews.length ? (
              <ul className="mt-3 space-y-3">
                {reviews.map((r) => (
                  <li key={r.id} className="rounded-lg border border-line bg-surface p-4 text-sm">
                    <p aria-label={`${r.rating} out of 5`} className="flex gap-0.5">
                      {Array.from({ length: 5 }, (_, i) => (
                        <Star
                          key={i}
                          className={`size-4 ${i < r.rating ? 'fill-marigold text-marigold' : 'text-line'}`}
                          aria-hidden
                        />
                      ))}
                    </p>
                    {r.title ? <p className="mt-1 font-medium">{r.title}</p> : null}
                    {r.body ? <p className="mt-1 text-ink-muted">{r.body}</p> : null}
                    <p className="mt-1 text-xs text-ink-muted">
                      {r.author} · {formatDate(r.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">No reviews yet.</p>
            )}
          </section>
        </div>
        <BookingPanel artist={a} />
      </div>
    </div>
  );
}
