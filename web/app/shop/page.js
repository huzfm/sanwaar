import Link from 'next/link';
import { Suspense } from 'react';
import { BadgeCheck, MapPin, Repeat } from 'lucide-react';
import { getCategories, getCities } from '@/lib/server-api';
import { pageWidth } from '@/lib/utils';
import { ShopBrowser } from './shop-browser';
import { ProductGridSkeleton } from './skeleton';

export const metadata = {
  title: 'Shop bridal wear',
  description:
    'Browse verified lehengas, sherwanis, sarees and more to buy or rent for your wedding.',
  alternates: { canonical: '/shop' },
};

export default async function ShopPage() {
  const [categories, cities] = await Promise.all([getCategories(), getCities()]);
  const notes = [
    [BadgeCheck, 'Every piece verified'],
    [Repeat, 'Buy it or rent it'],
    cities.length ? [MapPin, `${cities.length} ${cities.length === 1 ? 'city' : 'cities'}`] : null,
  ].filter(Boolean);

  return (
    <>
      <section className="relative overflow-hidden bg-blush">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-48 -right-24 size-[34rem] rounded-full bg-marigold/35 blur-3xl"
        />
        <div
          className={`${pageWidth} relative flex flex-wrap items-end justify-between gap-x-10 gap-y-6 py-[clamp(2.25rem,5vw,4.5rem)]`}
        >
          <div>
            <nav
              aria-label="Breadcrumb"
              className="mb-5 flex items-center gap-2 text-xs text-ink-muted"
            >
              <Link className="hover:text-brand hover:underline" href="/">
                Home
              </Link>
              <span aria-hidden>/</span>
              <span aria-current="page">Shop</span>
            </nav>
            <p className="flex items-center gap-3 text-[0.69rem] font-[650] tracking-[0.17em] text-brand uppercase">
              <span aria-hidden className="h-px w-[2.3rem] bg-current" />
              Bridal wear to buy or rent
            </p>
            <h1 className="mt-3 text-[clamp(2.6rem,6vw,5.25rem)] leading-[1.02] tracking-[-0.05em]">
              The{' '}
              <em className="font-[family-name:Georgia,serif] font-normal text-brand">
                collection.
              </em>
            </h1>
            <p className="mt-4 max-w-md text-[clamp(0.95rem,1.1vw,1.05rem)] leading-[1.65] text-ink-muted">
              Lehengas, sherwanis and sarees from trusted ateliers, each one checked by hand. Filter
              by occasion, colour and size to find yours.
            </p>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2.5 text-[0.82rem] text-brand-deep md:flex-col md:border-l md:border-brand-deep/15 md:pl-6">
            {notes.map(([Icon, label]) => (
              <li key={label} className="flex items-center gap-2.5">
                <Icon className="size-4 stroke-[1.6] text-brand" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className={`${pageWidth} pt-[clamp(1.25rem,2.5vw,2rem)] pb-[clamp(3rem,6vw,6rem)]`}>
        <Suspense fallback={<ProductGridSkeleton className="mt-24" />}>
          <ShopBrowser categories={categories} cities={cities} />
        </Suspense>
      </div>
    </>
  );
}
