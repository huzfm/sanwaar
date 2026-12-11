import Link from 'next/link';
export function CollectionHeading({ title, description, section }) {
  return (
    <header className="mb-7 border-b border-line pb-6">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-xs text-ink-muted">
        <Link className="hover:underline" href="/">
          Home
        </Link>
        <span aria-hidden>/</span>
        <span aria-current="page">{section}</span>
      </nav>
      <h1 className="font-serif text-4xl sm:text-5xl">{title}</h1>
      <p className="mt-3 max-w-prose text-ink-muted">{description}</p>
    </header>
  );
}
