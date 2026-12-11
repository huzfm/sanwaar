import { CollectionHeading } from '@/components/site/collection-heading';
import { section } from '@/lib/utils';
import Image from 'next/image';
import Link from 'next/link';
import { CalendarHeart, Star } from 'lucide-react';
import { getArtists } from '@/lib/server-api';
import { ARTIST_TYPE_LABEL, formatPaise } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/site/empty-state';

export const metadata = {
  title: 'Bridal makeup artists & hairstylists',
  description: 'Book verified bridal makeup artists and hairstylists at home or in studio.',
  alternates: { canonical: '/artists' },
};

export default async function ArtistsPage() {
  const artists = await getArtists();
  return (
    <div className={section}>
      <CollectionHeading
        title="Makeup & hair artists"
        description="Explore bridal portfolios, compare services and book a time that suits you."
        section="Artists"
      />
      {artists.length ? (
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {artists.map((a) => (
            <li key={a.id}>
              <Link
                href={`/artists/${a.slug}`}
                className="group block overflow-hidden rounded-lg border border-line bg-surface hover:shadow-soft"
              >
                <div className="relative aspect-4/3 bg-blush">
                  {a.portfolio?.[0] ? (
                    <Image
                      src={a.portfolio[0].url}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                      className="object-cover"
                    />
                  ) : null}
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-xl text-brand-deep group-hover:text-brand">
                      {a.displayName}
                    </h2>
                    {a.rating.count ? (
                      <span className="inline-flex items-center gap-1 text-sm">
                        <Star className="size-4 fill-marigold text-marigold" aria-hidden />{' '}
                        {a.rating.average}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="progress">{ARTIST_TYPE_LABEL[a.type]}</Badge>
                    {a.city ? <Badge variant="outline">{a.city.name}</Badge> : null}
                  </div>
                  {a.startingPricePaise != null ? (
                    <p className="mt-2 text-sm text-ink-muted">
                      From{' '}
                      <span className="font-semibold text-ink">
                        {formatPaise(a.startingPricePaise)}
                      </span>
                    </p>
                  ) : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState className="mt-8" icon={CalendarHeart} title="Artists are joining soon">
          We’re onboarding artists in your city. Check back shortly.
        </EmptyState>
      )}
    </div>
  );
}
