import Link from 'next/link';
import { cacheLife } from 'next/cache';
import { cn, section } from '@/lib/utils';

export async function SiteFooter() {
  'use cache';
  cacheLife('days'); // the year changes once a year
  return (
    <footer className="mt-10 bg-brand-deep text-white/90 print:hidden">
      <div className={cn(section, 'grid gap-7 sm:grid-cols-[2fr_1fr_1fr]')}>
        <div>
          <p className="font-serif text-2xl text-white">Sanwaar</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/80">
            Bridal wear to buy or rent, and artists to complete the look. Every piece is checked by
            our team.
          </p>
        </div>
        <nav aria-label="Shop" className="text-sm">
          <p className="mb-2 font-semibold text-white">Shop</p>
          <ul className="space-y-1.5">
            <li>
              <Link className="hover:underline" href="/shop?category=lehenga">
                Lehengas
              </Link>
            </li>
            <li>
              <Link className="hover:underline" href="/shop?category=sherwani">
                Sherwanis
              </Link>
            </li>
            <li>
              <Link className="hover:underline" href="/shop?mode=RENT">
                Rent an outfit
              </Link>
            </li>
            <li>
              <Link className="hover:underline" href="/artists">
                Makeup & hair artists
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="Help" className="text-sm">
          <p className="mb-2 font-semibold text-white">Help</p>
          <ul className="space-y-1.5">
            <li>
              <Link className="hover:underline" href="/support">
                Contact support
              </Link>
            </li>
            <li>
              <Link className="hover:underline" href="/policies">
                Rental, returns & privacy
              </Link>
            </li>
            <li>
              <Link className="hover:underline" href="/orders">
                Track an order
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <p className="border-t border-white/15 py-4 text-center text-xs text-white/70">
        © {new Date().getFullYear()} Sanwaar. Made with care in Kashmir.
      </p>
    </footer>
  );
}
