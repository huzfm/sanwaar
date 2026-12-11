'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { ArrowRight, Heart, Menu, Search, ShoppingBag, UserRound, X } from 'lucide-react';
import { useCart, useMe } from '@/hooks/use-session';
import { cn, pageWidth } from '@/lib/utils';

const icon = 'grid min-h-11 min-w-11 place-items-center hover:text-brand';
const svg = '[&_svg]:size-[1.15rem] [&_svg]:stroke-[1.5]';
const navLink =
  "relative content-center min-h-[2.65rem] text-[0.82rem] tracking-wide max-md:min-h-10 max-md:text-[0.8rem] after:absolute after:inset-x-0 after:bottom-[0.35rem] after:h-px after:scale-x-0 after:bg-current after:transition-transform after:duration-180 after:content-[''] hover:after:scale-x-100 focus-visible:-outline-offset-2 focus-visible:outline-ivory focus-visible:after:scale-x-100 aria-[current=page]:after:scale-x-100";

const links = [
  ['/shop', 'Shop collection'],
  ['/shop?mode=RENT', 'Rent an outfit'],
  ['/artists', 'Makeup & hair'],
];

function Header({ pathname = '', mode, query = '', me, count = 0, pending = false }) {
  const [panel, setPanel] = useState(null);
  const menuButton = useRef(null);
  const searchButton = useRef(null);
  const open = panel === 'menu';
  const searching = panel === 'search';
  function closePanel() {
    (searching ? searchButton : menuButton).current?.focus();
    setPanel(null);
  }
  const active = pathname === '/shop' && mode === 'RENT' ? '/shop?mode=RENT' : pathname;
  return (
    <header
      className="sticky top-0 z-40 border-b border-line bg-ivory print:hidden"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setPanel(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && panel) closePanel();
      }}
    >
      <div
        className={cn(
          pageWidth,
          'grid min-h-[4.85rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center max-md:w-[calc(100%-1rem)] max-md:min-h-[3.65rem]',
        )}
      >
        <div className={cn('flex items-center', svg)}>
          <button
            className={cn(icon, 'md:hidden')}
            aria-label={open ? 'Close menu' : 'Open menu'}
            ref={menuButton}
            disabled={pending}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setPanel(open ? null : 'menu')}
          >
            {open ? <X /> : <Menu />}
          </button>
          <button
            ref={searchButton}
            disabled={pending}
            className="inline-flex min-h-11 items-center gap-2.5 rounded-full border border-input px-5 text-[0.82rem] text-ink-muted transition-colors hover:border-brand hover:text-brand aria-expanded:border-brand aria-expanded:text-brand-deep max-md:min-w-11 max-md:justify-center max-md:px-0"
            aria-label={searching ? 'Close search' : 'Search collection'}
            aria-expanded={searching}
            aria-controls="collection-search"
            onClick={() => setPanel(searching ? null : 'search')}
          >
            {searching ? <X /> : <Search />}
            <span className="max-md:hidden">
              {searching ? 'Close search' : 'Search the collection'}
            </span>
          </button>
        </div>
        <Link href="/" onClick={() => setPanel(null)}>
          <Image
            src="/logo.webp"
            alt="Sanwaar"
            width={852}
            height={400}
            preload
            className="block h-11 w-auto md:h-[clamp(3rem,5vw,4.25rem)]"
          />
        </Link>
        <div className={cn('ml-auto flex items-center justify-end md:gap-1', svg)}>
          <Link className={icon} href="/wishlist" aria-label="Wishlist">
            <Heart />
          </Link>
          <Link className={cn(icon, 'relative')} href="/cart" aria-label={`Bag, ${count} items`}>
            <ShoppingBag />
            {count > 0 && (
              <span className="absolute -right-0.5 top-0 rounded-full bg-brand px-1 text-[10px] text-white">
                {count}
              </span>
            )}
          </Link>
          <Link
            className="ml-2.5 hidden min-h-11 items-center gap-2.5 border-l border-line pl-4 text-[0.82rem] hover:text-brand md:inline-flex"
            href={me ? '/account' : `/login?next=${encodeURIComponent(pathname || '/')}`}
            aria-label={me ? 'Your account' : 'Sign in'}
          >
            <UserRound className="size-4" />
            <span className="max-w-28 truncate">
              {me?.firstName || (me ? 'Account' : 'Sign in')}
            </span>
          </Link>
        </div>
      </div>
      <nav
        className="flex justify-center gap-[clamp(2rem,5vw,5rem)] bg-brand-deep text-ivory max-md:justify-evenly max-md:gap-1"
        aria-label="Main"
      >
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className={navLink}
            aria-current={active === href ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
        <Link
          className={cn(navLink, 'hidden md:block')}
          href="/support"
          aria-current={pathname === '/support' ? 'page' : undefined}
        >
          Help
        </Link>
      </nav>
      {searching && (
        <form
          id="collection-search"
          className="flex items-center gap-3 border-t border-line bg-surface px-[max(1rem,4vw)] py-[0.85rem]"
          role="search"
          action="/shop"
        >
          <label className="sr-only" htmlFor="nav-q">
            Search the collection
          </label>
          <input
            id="nav-q"
            name="q"
            type="search"
            autoFocus
            defaultValue={query}
            placeholder="Search lehengas, sherwanis, colours…"
            className="min-w-0 flex-1 rounded-full border border-input px-5 py-2.5 text-base outline-offset-0 focus-visible:border-brand"
          />
          <button
            type="submit"
            className="flex items-center gap-2.5 rounded-full bg-brand px-5 py-2.5 text-sm text-white hover:bg-brand-deep"
          >
            Search <ArrowRight aria-hidden className="size-4" />
          </button>
        </form>
      )}
      {open && (
        <nav
          id="mobile-nav"
          aria-label="Mobile"
          className="border-t border-line px-5 py-2 md:hidden"
        >
          {[
            [
              me ? '/account' : `/login?next=${encodeURIComponent(pathname || '/')}`,
              me ? 'Your account' : 'Sign in',
            ],
            ['/orders', 'Orders'],
            ['/bookings', 'Bookings'],
            ['/support', 'Help'],
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href}
              onClick={() => setPanel(null)}
              className="flex items-center justify-between border-b border-line py-3 text-sm last:border-0"
              aria-current={active === href ? 'page' : undefined}
            >
              {label} <ArrowRight aria-hidden className="size-4 text-brand" />
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
export function SiteHeaderFallback() {
  return <Header pending />;
}
export function SiteHeader() {
  const pathname = usePathname();
  const params = useSearchParams();
  const { data: me } = useMe();
  const { data: cart } = useCart({ enabled: Boolean(me) });
  return (
    <Header
      key={pathname + params.toString()}
      pathname={pathname}
      query={params.get('q') || ''}
      mode={params.get('mode')}
      me={me}
      count={cart?.items?.length}
    />
  );
}
