'use client';

import { useMemo, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, Search, SearchX, SlidersHorizontal, X } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Sheet, SheetClose, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { ProductCard } from '@/components/shop/product-card';
import { EmptyState } from '@/components/site/empty-state';
import { ProductGridSkeleton, productGrid } from './skeleton';

const PAGE_SIZE = 24;
const OCCASIONS = ['Wedding', 'Nikah', 'Reception', 'Engagement', 'Mehndi', 'Haldi'];
const COLORS = [
  ['Pink', 'bg-[#e8a3b5]'],
  ['Red', 'bg-[#b3261e]'],
  ['Maroon', 'bg-[#6d1f2a]'],
  ['Ivory', 'bg-[#f6efe0]'],
  ['Gold', 'bg-[#c9a24a]'],
  ['Green', 'bg-[#2f6b4f]'],
  ['Blue', 'bg-[#2e4a8a]'],
  ['Yellow', 'bg-[#e9c23c]'],
];
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const PRICE_RANGES = [
  ['', '25000', 'Under ₹25,000'],
  ['25000', '50000', '₹25,000 – ₹50,000'],
  ['50000', '100000', '₹50,000 – ₹1,00,000'],
  ['100000', '', 'Above ₹1,00,000'],
];
const SORTS = [
  ['newest', 'Newest'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
  ['rating', 'Top rated'],
];
const MODES = [
  ['', 'All'],
  ['RENT', 'Rent'],
  ['BUY', 'Buy'],
];
const FILTER_KEYS = [
  'q',
  'category',
  'city',
  'mode',
  'occasion',
  'color',
  'size',
  'minPrice',
  'maxPrice',
  'sort',
  'page',
];
/** Filters that live in the drawer (category and mode have their own controls). */
const DRAWER_KEYS = ['occasion', 'color', 'city', 'size', 'minPrice', 'maxPrice'];
const CHIP_KEYS = ['category', 'mode', ...DRAWER_KEYS];

const rupees = (v) => `₹${Number(v).toLocaleString('en-IN')}`;

const chip =
  'inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-[0.82rem] text-ink transition-colors hover:border-brand hover:text-brand aria-pressed:border-brand-deep aria-pressed:bg-brand-deep aria-pressed:text-ivory focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';
const field =
  'h-11 w-full rounded-full border border-input bg-surface px-4 text-sm outline-none placeholder:text-ink-muted/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

export function ShopBrowser({ categories, cities }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const resultsRef = useRef(null);
  const params = useMemo(
    () => Object.fromEntries(FILTER_KEYS.map((k) => [k, sp.get(k) ?? ''])),
    [sp],
  );
  const page = Number(params.page) || 1;

  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ['products', params],
    queryFn: () =>
      api(
        `/products${qs({
          ...params,
          // Price filters are entered in rupees; the API takes paise.
          minPrice: params.minPrice ? Number(params.minPrice) * 100 : '',
          maxPrice: params.maxPrice ? Number(params.maxPrice) * 100 : '',
          limit: PAGE_SIZE,
        })}`,
        { withMeta: true },
      ),
    placeholderData: keepPreviousData,
  });

  function set(next) {
    const merged = { ...params, ...next };
    if (!('page' in next)) merged.page = '';
    router.replace(`${pathname}${qs(merged)}`, { scroll: false });
  }
  const toggle = (key, value) => set({ [key]: params[key] === value ? '' : value });
  function goToPage(n) {
    set({ page: n > 1 ? String(n) : '' });
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const clearAll = () => router.replace(pathname, { scroll: false });

  const products = data?.data ?? [];
  const meta = data?.meta;
  const total = meta?.total;
  const drawerCount = DRAWER_KEYS.filter((k) => params[k]).length;
  const activeChips = [...(params.q ? ['q'] : []), ...CHIP_KEYS.filter((k) => params[k])];
  const label = {
    q: (v) => `“${v}”`,
    category: (v) => categories.find((c) => c.slug === v)?.name ?? v,
    city: (v) => cities.find((c) => c.slug === v)?.name ?? v,
    mode: (v) => (v === 'RENT' ? 'To rent' : 'To buy'),
    size: (v) => `Size ${v}`,
    minPrice: (v) => `From ${rupees(v)}`,
    maxPrice: (v) => `Up to ${rupees(v)}`,
  };
  const first = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const last = total ? Math.min(total, first + products.length - 1) : 0;

  return (
    <div>
      {/* Category rail */}
      <nav
        aria-label="Categories"
        className="-mx-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <ul className="flex min-w-max gap-[clamp(1.25rem,2.6vw,2.5rem)] border-b border-line px-1">
          {[{ slug: '', name: 'All pieces' }, ...categories].map((c) => {
            const current = params.category === c.slug;
            return (
              <li key={c.slug || 'all'}>
                <button
                  type="button"
                  aria-current={current ? 'page' : undefined}
                  onClick={() => set({ category: c.slug })}
                  className="relative min-h-12 font-serif text-[1.05rem] whitespace-nowrap text-ink-muted transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:origin-left after:scale-x-0 after:bg-brand after:transition-transform after:duration-300 hover:text-brand-deep focus-visible:outline-offset-[-2px] aria-[current=page]:text-brand-deep aria-[current=page]:after:scale-x-100"
                >
                  {c.name}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Toolbar */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div
          role="group"
          aria-label="Rent or buy"
          className="inline-flex rounded-full border border-line bg-surface p-1"
        >
          {MODES.map(([value, text]) => (
            <button
              key={text}
              type="button"
              aria-pressed={params.mode === value}
              onClick={() => set({ mode: value })}
              className="min-h-9 rounded-full px-4 text-[0.82rem] text-ink-muted transition-colors hover:text-brand-deep aria-pressed:bg-brand-deep aria-pressed:text-ivory focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {text}
            </button>
          ))}
        </div>

        <form
          role="search"
          className="relative order-last w-full sm:order-none sm:w-auto sm:min-w-64 sm:flex-1 lg:max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: new FormData(e.currentTarget).get('q')?.toString().trim() ?? '' });
          }}
        >
          <label htmlFor="q" className="sr-only">
            Search the collection
          </label>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 stroke-[1.6] text-ink-muted"
          />
          <input
            id="q"
            name="q"
            type="search"
            key={params.q}
            defaultValue={params.q}
            placeholder="Search lehengas, colours, ateliers…"
            className={cn(field, 'pl-10')}
          />
        </form>

        <div className="ml-auto flex items-center gap-3">
          <Sheet>
            <SheetTrigger asChild>
              <button type="button" className={cn(chip, 'min-h-11 px-5')}>
                <SlidersHorizontal aria-hidden className="size-4 stroke-[1.6]" />
                Filters
                {drawerCount ? (
                  <span className="grid size-5 place-items-center rounded-full bg-brand text-[0.68rem] font-semibold text-white">
                    {drawerCount}
                  </span>
                ) : null}
              </button>
            </SheetTrigger>
            <SheetContent
              title="Refine"
              description="Narrow the collection to the pieces you love."
              footer={
                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    disabled={!drawerCount}
                    onClick={() => set(Object.fromEntries(DRAWER_KEYS.map((k) => [k, ''])))}
                    className="text-sm font-medium text-brand-deep underline-offset-4 hover:underline disabled:opacity-40"
                  >
                    Clear filters
                  </button>
                  <SheetClose asChild>
                    <Button size="lg" className="h-12 min-w-44 rounded-full">
                      {total == null
                        ? 'Show pieces'
                        : `Show ${total} piece${total === 1 ? '' : 's'}`}
                    </Button>
                  </SheetClose>
                </div>
              }
            >
              <FilterGroup title="Occasion">
                <div className="flex flex-wrap gap-2">
                  {OCCASIONS.map((o) => (
                    <button
                      key={o}
                      type="button"
                      aria-pressed={params.occasion === o}
                      onClick={() => toggle('occasion', o)}
                      className={chip}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </FilterGroup>

              <FilterGroup title="Colour">
                <div className="grid grid-cols-4 gap-x-2 gap-y-4">
                  {COLORS.map(([name, swatch]) => {
                    const on = params.color === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggle('color', name)}
                        className="group flex flex-col items-center gap-2 rounded-md text-xs text-ink-muted aria-pressed:text-brand-deep focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <span
                          className={cn(
                            'grid size-10 place-items-center rounded-full ring-1 ring-ink/10 ring-offset-2 ring-offset-ivory transition-all group-hover:ring-brand/50',
                            swatch,
                            on && 'ring-2 ring-brand-deep group-hover:ring-brand-deep',
                          )}
                        >
                          {on ? (
                            <Check
                              aria-hidden
                              className={cn(
                                'size-4',
                                ['Ivory', 'Gold', 'Yellow', 'Pink'].includes(name)
                                  ? 'text-brand-deep'
                                  : 'text-white',
                              )}
                            />
                          ) : null}
                        </span>
                        {name}
                      </button>
                    );
                  })}
                </div>
              </FilterGroup>

              {cities.length ? (
                <FilterGroup title="City">
                  <div className="flex flex-wrap gap-2">
                    {cities.map((c) => (
                      <button
                        key={c.slug}
                        type="button"
                        aria-pressed={params.city === c.slug}
                        onClick={() => toggle('city', c.slug)}
                        className={chip}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                </FilterGroup>
              ) : null}

              <FilterGroup title="Size">
                <div className="flex flex-wrap gap-2">
                  {SIZES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={params.size === s}
                      onClick={() => toggle('size', s)}
                      className={cn(chip, 'min-w-12 justify-center px-3')}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <label htmlFor="f-size" className="mt-3 block text-xs text-ink-muted">
                  Or enter a size (e.g. 40)
                </label>
                <input
                  id="f-size"
                  key={params.size}
                  defaultValue={SIZES.includes(params.size) ? '' : params.size}
                  placeholder="Custom size"
                  className={cn(field, 'mt-1.5')}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== params.size) set({ size: v });
                  }}
                />
              </FilterGroup>

              <FilterGroup title="Price">
                <div className="flex flex-wrap gap-2">
                  {PRICE_RANGES.map(([min, max, text]) => (
                    <button
                      key={text}
                      type="button"
                      aria-pressed={params.minPrice === min && params.maxPrice === max}
                      onClick={() =>
                        params.minPrice === min && params.maxPrice === max
                          ? set({ minPrice: '', maxPrice: '' })
                          : set({ minPrice: min, maxPrice: max })
                      }
                      className={chip}
                    >
                      {text}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <PriceInput
                    label="Minimum price"
                    placeholder="Min ₹"
                    value={params.minPrice}
                    onCommit={(v) => set({ minPrice: v })}
                  />
                  <span aria-hidden className="text-ink-muted">
                    –
                  </span>
                  <PriceInput
                    label="Maximum price"
                    placeholder="Max ₹"
                    value={params.maxPrice}
                    onCommit={(v) => set({ maxPrice: v })}
                  />
                </div>
              </FilterGroup>
            </SheetContent>
          </Sheet>

          <div className="flex items-center gap-2">
            <label htmlFor="sort" className="text-sm text-ink-muted max-sm:sr-only">
              Sort
            </label>
            <NativeSelect
              id="sort"
              value={params.sort || 'newest'}
              onChange={(e) => set({ sort: e.target.value })}
              className="w-44 [&_select]:h-11 [&_select]:rounded-full [&_select]:pl-4"
            >
              {SORTS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      </div>

      {/* Active filters */}
      {activeChips.length ? (
        <ul className="mt-4 flex flex-wrap items-center gap-2" aria-label="Active filters">
          {activeChips.map((k) => (
            <li key={k}>
              <button
                type="button"
                onClick={() => set({ [k]: '' })}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-blush px-3 text-xs text-brand-deep transition-colors hover:bg-brand hover:text-white"
              >
                {label[k]?.(params[k]) ?? params[k]}
                <X aria-hidden className="size-3.5" />
                <span className="sr-only">Remove filter</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={clearAll}
              className="min-h-8 px-1 text-xs font-medium text-brand underline-offset-4 hover:underline"
            >
              Clear all
            </button>
          </li>
        </ul>
      ) : null}

      {/* Results */}
      <section
        ref={resultsRef}
        aria-label="Products"
        aria-live="polite"
        aria-busy={isFetching}
        className="mt-8 scroll-mt-40"
      >
        <p className="mb-6 flex items-center gap-3 text-[0.69rem] font-[650] tracking-[0.17em] text-ink-muted uppercase">
          <span aria-hidden className="h-px w-[2.3rem] bg-current" />
          {total == null
            ? ' '
            : total === 0
              ? 'No pieces'
              : `Showing ${first}–${last} of ${total} piece${total === 1 ? '' : 's'}`}
        </p>

        {isPending ? (
          <ProductGridSkeleton />
        ) : isError ? (
          <EmptyState
            title="We couldn't load the collection"
            action={<Button onClick={() => refetch()}>Try again</Button>}
          />
        ) : products.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Nothing matches yet"
            action={
              <Button variant="outline" onClick={clearAll}>
                Browse all pieces
              </Button>
            }
          >
            Try removing a filter or searching for something else.
          </EmptyState>
        ) : (
          <>
            <ul
              className={cn(
                productGrid,
                'transition-opacity duration-300',
                isFetching && 'opacity-60',
              )}
            >
              {products.map((p, i) => (
                <li key={p.id}>
                  <ProductCard product={p} priority={i < 4} />
                </li>
              ))}
            </ul>
            {meta?.totalPages > 1 ? (
              <Pagination page={page} totalPages={meta.totalPages} onChange={goToPage} />
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

function FilterGroup({ title, children }) {
  return (
    <fieldset className="border-b border-line py-6 last:border-b-0">
      <legend className="float-left mb-4 w-full text-[0.69rem] font-[650] tracking-[0.17em] text-brand uppercase">
        {title}
      </legend>
      <div className="clear-both">{children}</div>
    </fieldset>
  );
}

function PriceInput({ label, placeholder, value, onCommit }) {
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      className={field}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={(e) => {
        const v = e.target.value.replace(/\D/g, '');
        if (v !== value) onCommit(v);
      }}
    />
  );
}

/** Page numbers with ellipses: 1 … 4 5 6 … 12 */
function pageList(page, total) {
  const set = new Set([1, total, page - 1, page, page + 1]);
  const pages = [...set].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  return pages.flatMap((p, i) => (i && p - pages[i - 1] > 1 ? ['…', p] : [p]));
}

function Pagination({ page, totalPages, onChange }) {
  const arrow =
    'grid size-11 place-items-center rounded-full border border-brand-deep/20 text-brand-deep transition-colors hover:border-brand hover:bg-brand hover:text-white disabled:pointer-events-none disabled:opacity-35 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-4 [&_svg]:stroke-[1.6]';
  return (
    <nav
      aria-label="Pagination"
      className="mt-[clamp(3rem,5vw,4.5rem)] flex items-center justify-center gap-2 border-t border-line pt-8"
    >
      <button
        type="button"
        className={arrow}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Previous page"
      >
        <ArrowLeft aria-hidden />
      </button>
      <ol className="flex items-center gap-1 px-2">
        {pageList(page, totalPages).map((p, i) =>
          p === '…' ? (
            <li key={`gap-${i}`} aria-hidden className="w-6 text-center text-ink-muted">
              …
            </li>
          ) : (
            <li key={p}>
              <button
                type="button"
                aria-current={p === page ? 'page' : undefined}
                onClick={() => onChange(p)}
                className="grid size-11 place-items-center rounded-full font-serif text-[1.05rem] text-ink-muted tabular-nums transition-colors hover:text-brand-deep aria-[current=page]:bg-brand-deep aria-[current=page]:text-ivory focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="sr-only">Page </span>
                {p}
              </button>
            </li>
          ),
        )}
      </ol>
      <button
        type="button"
        className={arrow}
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label="Next page"
      >
        <ArrowRight aria-hidden />
      </button>
    </nav>
  );
}
