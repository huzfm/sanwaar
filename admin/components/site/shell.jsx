'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Banknote,
  BarChart3,
  CalendarHeart,
  ClipboardList,
  Cog,
  FileClock,
  Flag,
  FolderTree,
  HandCoins,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  MapPin,
  Menu,
  MessageSquareText,
  Package,
  ShieldAlert,
  Shirt,
  Store,
  Truck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useStaff, useStaffLogout } from '@/hooks/use-staff';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

const OPS = ['MANAGER', 'ADMIN', 'SUPER_ADMIN'];
const ADMIN = ['ADMIN', 'SUPER_ADMIN'];

/** Navigation per role. The API enforces the same permissions; hiding links is only UX. */
const NAV = [
  {
    group: 'Overview',
    roles: OPS,
    items: [
      ['/dashboard', 'Dashboard', LayoutDashboard],
      ['/reports', 'Reports', BarChart3],
    ],
  },
  {
    group: 'Catalog',
    roles: OPS,
    items: [
      ['/products', 'Product approvals', BadgeCheck],
      ['/vendors', 'Vendors', Store, ADMIN],
      ['/categories', 'Categories', FolderTree, ADMIN],
    ],
  },
  {
    group: 'Operations',
    roles: OPS,
    items: [
      ['/orders', 'Orders & rentals', Package],
      ['/tasks', 'Delivery tasks', Truck],
      ['/cod', 'COD reconciliation', HandCoins],
      ['/deposits', 'Deposits', Wallet, ADMIN],
    ],
  },
  {
    group: 'Artists',
    roles: OPS,
    items: [
      ['/artists', 'Artists', CalendarHeart, ADMIN],
      ['/bookings', 'Bookings', ClipboardList],
    ],
  },
  {
    group: 'Customers',
    roles: OPS,
    items: [
      ['/customers', 'Customers', Users],
      ['/support', 'Support', LifeBuoy],
      ['/reviews', 'Reviews', MessageSquareText],
      ['/risk', 'Risk flags', ShieldAlert],
    ],
  },
  {
    group: 'Admin',
    roles: ADMIN,
    items: [
      ['/payouts', 'Payouts', Banknote],
      ['/staff', 'Staff', UserCog],
      ['/cities', 'Cities & areas', MapPin],
      ['/settings', 'Settings', Cog],
      ['/audit', 'Audit log', FileClock],
      ['/privacy', 'Data requests', Flag],
    ],
  },
  { group: 'Staff', roles: ['MANAGER'], items: [['/staff', 'Delivery executives', UserCog]] },
  {
    group: 'Vendor',
    roles: ['VENDOR'],
    items: [
      ['/vendor', 'Overview', LayoutDashboard],
      ['/vendor/products', 'Products', Shirt],
      ['/vendor/orders', 'Orders', Package],
      ['/vendor/payouts', 'Payouts', Banknote],
      ['/vendor/profile', 'Business & KYC', Store],
    ],
  },
  {
    group: 'Artist',
    roles: ['ARTIST'],
    items: [
      ['/artist', 'Bookings', CalendarHeart],
      ['/artist/schedule', 'Schedule', ClipboardList],
      ['/artist/profile', 'Profile', UserCog],
      ['/artist/payouts', 'Payouts', Banknote],
    ],
  },
  {
    group: 'Delivery',
    roles: ['DELIVERY_EXECUTIVE'],
    items: [
      ['/delivery', 'My tasks', Truck],
      ['/delivery/wallet', 'Cash wallet', Wallet],
    ],
  },
];

const ROLE_LABEL = {
  SUPER_ADMIN: 'Super admin',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  VENDOR: 'Vendor',
  ARTIST: 'Artist',
  DELIVERY_EXECUTIVE: 'Delivery',
};

// Staggered nav-item widths for the loading sidebar.
const SKELETON_WIDTHS = [
  'w-3/5',
  'w-3/4',
  'w-11/12',
  'w-3/4',
  'w-11/12',
  'w-3/4',
  'w-11/12',
  'w-3/4',
];

/** Same frame as the workspace, so the page doesn't jump once the session resolves. */
export function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh" role="status" aria-label="Opening your workspace">
      <div className="hidden h-dvh w-64 shrink-0 border-r border-brand-deep bg-brand-deep px-6 py-6 text-ivory lg:block">
        <div className="h-8 w-32 rounded bg-ivory/15" />
        <div className="mt-10 space-y-3">
          {SKELETON_WIDTHS.map((w, i) => (
            <div key={i} className={`h-4 rounded bg-ivory/10 ${w}`} />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-14 border-b border-line bg-surface" />
        <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-7">
          <div className="h-8 w-48 animate-pulse rounded bg-muted" />
          <div className="mt-3 h-4 w-72 animate-pulse rounded bg-muted" />
          <div className="mt-8 h-64 animate-pulse rounded-lg bg-muted" />
        </div>
      </div>
      <span className="sr-only">Opening your workspace…</span>
    </div>
  );
}

export function Shell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menuButton = useRef(null);
  const { data: me, isPending, error, refetch } = useStaff();
  const logout = useStaffLogout();

  useEffect(() => {
    if (error?.status === 401) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [error, pathname, router]);

  if (error && error.status !== 401)
    return (
      <main className="mx-auto max-w-md px-5 py-20">
        <h1 className="text-2xl">
          {error.status === 403 ? 'Workspace access restricted' : 'Your workspace could not load'}
        </h1>
        <p className="my-4 text-sm text-ink-muted" role="alert">
          {error.message}
        </p>
        <div className="flex items-center gap-3">
          <Button onClick={() => refetch()}>Try again</Button>
          <Button variant="ghost" asChild>
            <Link href="/login">Sign in again</Link>
          </Button>
        </div>
      </main>
    );
  if (isPending || !me) return <ShellSkeleton />;

  const groups = NAV.filter((g) => g.roles.includes(me.role))
    .map((g) => ({
      ...g,
      items: g.items.filter(([, , , roles]) => !roles || roles.includes(me.role)),
    }))
    .filter((g) => g.items.length);
  const isActive = (href) =>
    pathname === href ||
    (href.split('/').length > 1 &&
      href !== '/vendor' &&
      href !== '/artist' &&
      href !== '/delivery' &&
      pathname.startsWith(`${href}/`));
  const executive = me.role === 'DELIVERY_EXECUTIVE';

  const renderNav = (dark) => (
    <nav aria-label="Sections" className="space-y-5">
      {groups.map((g) => (
        <div key={g.group}>
          <p
            className={cn(
              'px-3 text-xs font-semibold tracking-wide uppercase',
              dark ? 'text-line' : 'text-ink-muted',
            )}
          >
            {g.group}
          </p>
          <ul className="mt-1 space-y-0.5">
            {g.items.map(([href, label, Icon]) => (
              <li key={href}>
                <Link
                  href={href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(href) ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm',
                    dark
                      ? 'text-ivory hover:bg-[color-mix(in_srgb,var(--ivory)_11%,var(--brand-deep))]'
                      : 'text-ink hover:bg-accent',
                    isActive(href) &&
                      cn(
                        'bg-blush font-semibold',
                        dark ? 'text-brand-deep hover:bg-blush' : 'text-brand',
                      ),
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden /> {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div
      className="flex min-h-dvh"
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          setOpen(false);
          menuButton.current?.focus();
        }
      }}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-surface focus:p-3"
      >
        Skip to workspace
      </a>
      {!executive ? (
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-brand-deep bg-brand-deep px-3 py-5 text-ivory lg:block [&_:focus-visible]:outline-ivory">
          <Link
            href="/"
            className="mb-6 block border-b border-ivory/25 px-3 pb-5 font-serif text-3xl tracking-tight text-ivory"
          >
            Sanwaar{' '}
            <span className="font-sans text-xs font-normal text-line">
              {me.role === 'VENDOR' ? 'Partner' : 'Admin'}
            </span>
          </Link>
          {renderNav(true)}
        </aside>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur">
          <button
            className={cn('-ml-1 rounded-md p-2', !executive && 'lg:hidden')}
            onClick={() => setOpen((o) => !o)}
            ref={menuButton}
            aria-controls="workspace-menu"
            aria-label="Menu"
            aria-expanded={open}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <span className={cn('font-serif text-lg text-brand-deep', !executive && 'lg:hidden')}>
            Sanwaar
          </span>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-ink-muted sm:inline">{me.firstName ?? me.email}</span>
            <span className="border-l border-line pl-3 text-xs text-ink-muted">
              {ROLE_LABEL[me.role] ?? me.role}
            </span>
            <Link href="/account" className="text-ink-muted hover:text-ink">
              Account
            </Link>
            <button
              disabled={logout.isPending}
              onClick={() => logout.mutate()}
              className="inline-flex size-9 items-center justify-center gap-1 text-ink-muted hover:text-ink"
              aria-label="Sign out"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </div>
        </header>
        {open ? (
          <div
            id="workspace-menu"
            className={cn(
              'sticky top-14 z-20 max-h-[calc(100dvh-3.5rem)] overflow-y-auto overscroll-contain border-b border-line bg-surface p-3',
              !executive && 'lg:hidden',
            )}
          >
            {renderNav(false)}
          </div>
        ) : null}
        <main
          id="main"
          className={cn(
            'mx-auto w-full min-w-0 flex-1 px-4 py-6 sm:px-7 lg:py-8',
            executive ? 'max-w-xl' : 'max-w-7xl',
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
