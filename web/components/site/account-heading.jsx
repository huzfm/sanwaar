import Link from 'next/link';

const destinations = [
  ['/account', 'Profile'],
  ['/orders', 'Orders'],
  ['/bookings', 'Bookings'],
  ['/wishlist', 'Wishlist'],
];
export function AccountHeading({ title, current }) {
  return (
    <header>
      <h1 className="mb-5 font-serif text-4xl text-brand-deep">{title}</h1>
      <nav
        aria-label="Your account"
        className="flex flex-wrap gap-x-5 border-b border-line text-sm"
      >
        {destinations.map(([href, label]) => (
          <Link
            href={href}
            key={href}
            aria-current={current === href ? 'page' : undefined}
            className="border-b-2 border-transparent py-2 text-ink-muted hover:text-brand aria-[current=page]:border-brand aria-[current=page]:font-medium aria-[current=page]:text-brand"
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
