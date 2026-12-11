import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, ArrowUpRight, BadgeCheck, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductCard } from '@/components/shop/product-card';
import { getArtists, getCategories, getFeaturedProducts } from '@/lib/server-api';
import { ARTIST_TYPE_LABEL, formatPaise } from '@/lib/format';
import { section, textLink } from '@/lib/utils';

const heading =
  'mb-[1.45rem] flex items-center justify-between gap-[0.7rem] max-[519px]:items-baseline';
const headingTitle = 'text-[clamp(1.85rem,2.6vw,2.8rem)] leading-[1.2]';
const headingLink = `${textLink} max-[519px]:text-[0.76rem]`;

const promises = [
  {
    icon: Sparkles,
    title: 'Buy or rent',
    text: 'Own your outfit, or rent it for the day and give it back.',
  },
  {
    icon: BadgeCheck,
    title: 'Sanwaar Verified',
    text: 'Every piece is checked by our team before it reaches you.',
  },
  {
    icon: Truck,
    title: 'Delivered & picked up',
    text: 'We deliver to your door and collect rentals after the function.',
  },
  {
    icon: ShieldCheck,
    title: 'Refundable deposit',
    text: 'Rental deposits come back after a quick quality check.',
  },
];

export default async function Home() {
  const [categories, products, artists] = await Promise.all([
    getCategories(),
    getFeaturedProducts(),
    getArtists(),
  ]);
  return (
    <>
      <section className="grid bg-blush md:grid-cols-[46%_54%]">
        <div className="self-center px-[1.4rem] py-[2.3rem] md:py-[clamp(3rem,5.2vw,6rem)] md:pr-8 md:pl-[max(4vw,calc((100vw_-_86rem)/2))]">
          <p className="flex items-center gap-3 text-[0.69rem] font-[650] tracking-[0.17em] text-brand uppercase">
            <span aria-hidden className="h-px w-[2.3rem] bg-current" />
            Wedding wear &amp; beauty
          </p>
          <h1 className="my-[0.85rem] text-[3.65rem] leading-[1.06] tracking-[-0.058em] md:my-[1.3rem] md:text-[clamp(3.55rem,5.8vw,6rem)]">
            The bridal
            <br />
            <em className="font-[family-name:Georgia,serif] font-normal text-brand">wardrobe.</em>
          </h1>
          <p className="max-w-lg text-[clamp(0.95rem,1.16vw,1.08rem)] leading-[1.65] text-ink-muted md:max-w-sm">
            Discover bridal wear to buy or rent, and the makeup and hair artists to complete your
            look.
          </p>
          <div className="mt-[1.15rem] flex flex-wrap items-center gap-x-6 gap-y-4 md:mt-[1.8rem]">
            <Button asChild size="lg" className="h-[2.9rem] rounded-xs px-[1.2rem]">
              <Link href="/shop">
                Shop the collection <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Link className={textLink} href="/artists">
              Book an artist <ArrowUpRight aria-hidden />
            </Link>
          </div>
        </div>
        <div className="relative h-[clamp(14rem,58vw,22rem)] overflow-hidden bg-blush md:h-auto">
          <Image
            src="/bridal-editorial.webp"
            alt="Bride in a ruby lehenga with antique gold embroidery"
            fill
            preload
            sizes="(min-width: 768px) 55vw, 100vw"
            className="object-cover object-[center_42%]"
          />
        </div>
      </section>
      <section className={section} aria-labelledby="cat-h">
        <div className={heading}>
          <h2 id="cat-h" className={headingTitle}>
            Shop by category
          </h2>
          <Link className={headingLink} href="/shop">
            View collection <ArrowRight aria-hidden />
          </Link>
        </div>
        <ul className="grid grid-cols-1 gap-[1.2rem] min-[520px]:grid-cols-3 min-[520px]:gap-[clamp(0.8rem,1.8vw,2rem)]">
          {[
            ['lehenga', 'Lehengas'],
            ['sherwani', 'Sherwanis'],
            ['saree', 'Sarees'],
          ].map(([slug, label]) => (
            <li key={slug}>
              <Link href={`/shop?category=${slug}`} className="group block">
                <div className="relative aspect-[1.85] overflow-hidden bg-blush min-[520px]:aspect-[1.57]">
                  <Image
                    src={`/${slug}.webp`}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 33vw, (min-width: 520px) 32vw, 100vw"
                    className="object-cover transition-transform duration-400 ease-[ease] group-hover:scale-[1.025]"
                  />
                </div>
                <div className="flex items-center justify-between gap-[0.7rem] border-b border-line py-3 font-serif text-[1.35rem] [&_svg]:size-4 [&_svg]:stroke-[1.6]">
                  {label}
                  <ArrowUpRight aria-hidden />
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {categories.some((c) => !['lehenga', 'sherwani', 'saree'].includes(c.slug)) && (
          <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-3">
            {categories
              .filter((c) => !['lehenga', 'sherwani', 'saree'].includes(c.slug))
              .map((c) => (
                <li key={c.id}>
                  <Link href={`/shop?category=${c.slug}`} className={textLink}>
                    {c.name}
                    <ArrowUpRight aria-hidden />
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </section>

      <section className={`${section} border-t border-line`} aria-labelledby="new-h">
        <div className={heading}>
          <h2 id="new-h" className={headingTitle}>
            New this season
          </h2>
          <Link className={headingLink} href="/shop?sort=newest">
            View all <ArrowRight aria-hidden />
          </Link>
        </div>
        {products.length ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((p, i) => (
              <ProductCard key={p.id} product={p} priority={i < 2} />
            ))}
          </div>
        ) : (
          <p className="text-ink-muted">New pieces are on their way. Check back soon.</p>
        )}
      </section>

      <section className={`${section} border-t border-line`} aria-label="Why Sanwaar">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {promises.map(({ icon: Icon, title, text }) => (
            <li key={title} className="py-2 pr-4">
              <Icon className="size-6 text-brand" aria-hidden />
              <h3 className="mt-3 font-serif text-lg text-brand-deep">{title}</h3>
              <p className="mt-1 text-sm text-ink-muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      {artists.length ? (
        <section className={section} aria-labelledby="art-h">
          <div className={heading}>
            <h2 id="art-h" className={headingTitle}>
              Complete the look
            </h2>
            <Link className={headingLink} href="/artists">
              All artists <ArrowRight aria-hidden />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {artists.slice(0, 3).map((a) => (
              <Link
                key={a.id}
                href={`/artists/${a.slug}`}
                className="group flex gap-4 border-b border-line py-4 transition-colors hover:border-brand"
              >
                <div className="relative size-20 shrink-0 overflow-hidden bg-blush">
                  {a.portfolio?.[0] ? (
                    <Image
                      src={a.portfolio[0].url}
                      alt=""
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  ) : null}
                </div>
                <div>
                  <p className="font-serif text-lg text-ink group-hover:text-brand">
                    {a.displayName}
                  </p>
                  <p className="text-sm text-ink-muted">
                    {ARTIST_TYPE_LABEL[a.type]} · {a.city?.name}
                  </p>
                  {a.startingPricePaise != null ? (
                    <p className="mt-1 text-sm text-ink">
                      From {formatPaise(a.startingPricePaise)}
                    </p>
                  ) : null}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
