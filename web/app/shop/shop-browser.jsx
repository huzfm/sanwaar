'use client';

import { useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { SearchX, SlidersHorizontal, X } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { ProductCard } from '@/components/shop/product-card';
import { EmptyState } from '@/components/site/empty-state';
import { ProductGridSkeleton } from './skeleton';

const OCCASIONS = ['Wedding', 'Nikah', 'Reception', 'Engagement', 'Mehndi', 'Haldi'];
const COLORS = ['Pink', 'Red', 'Maroon', 'Ivory', 'Gold', 'Green', 'Blue', 'Yellow'];
const SORTS = [
  ['newest', 'Newest'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
  ['rating', 'Top rated'],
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

export function ShopBrowser({ categories, cities }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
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
          limit: 24,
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

  const products = data?.data ?? [];
  const meta = data?.meta;
  const activeFilters = [
    'category',
    'city',
    'mode',
    'occasion',
    'color',
    'size',
    'minPrice',
    'maxPrice',
  ].filter((k) => params[k]);
  const activeCount = activeFilters.length;
  const filterLabel = {
    category: (v) => categories.find((c) => c.slug === v)?.name ?? v,
    city: (v) => cities.find((c) => c.slug === v)?.name ?? v,
    mode: (v) => (v === 'RENT' ? 'Rent' : 'Buy'),
    size: (v) => `Size ${v}`,
    minPrice: (v) => `From ₹${Number(v).toLocaleString('en-IN')}`,
    maxPrice: (v) => `Up to ₹${Number(v).toLocaleString('en-IN')}`,
  };

  return (
    <div className="mt-6">
      <form
        role="search"
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: new FormData(e.currentTarget).get('q')?.toString().trim() ?? '' });
        }}
      >
        <label htmlFor="q" className="sr-only">
          Search
        </label>
        <Input
          id="q"
          name="q"
          key={params.q}
          defaultValue={params.q}
          placeholder="Search lehengas, sherwanis, colours…"
          className="h-11 bg-surface"
        />
        <div className="flex gap-2">
          <Button type="submit" size="lg" className="h-11">
            Search
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 md:hidden"
            onClick={() => setShowFilters((s) => !s)}
            aria-expanded={showFilters}
            aria-controls="filters"
          >
            <SlidersHorizontal aria-hidden /> Filters{activeCount ? ` (${activeCount})` : ''}
          </Button>
        </div>
      </form>

      <div className="mt-6 grid gap-6 md:grid-cols-[200px_minmax(0,1fr)] lg:gap-10">
        <aside
          id="filters"
          className={`${showFilters ? 'block' : 'hidden'} space-y-4 border-line md:block md:border-r md:pr-5`}
          aria-label="Filters"
        >
          <h2 className="font-serif text-xl">Filters</h2>
          <Filter
            label="Rent or buy"
            id="f-mode"
            value={params.mode}
            onChange={(v) => set({ mode: v })}
            options={[
              ['RENT', 'Rent'],
              ['BUY', 'Buy'],
            ]}
          />
          <Filter
            label="Category"
            id="f-cat"
            value={params.category}
            onChange={(v) => set({ category: v })}
            options={categories.map((c) => [c.slug, c.name])}
          />
          <Filter
            label="City"
            id="f-city"
            value={params.city}
            onChange={(v) => set({ city: v })}
            options={cities.map((c) => [c.slug, c.name])}
          />
          <Filter
            label="Occasion"
            id="f-occ"
            value={params.occasion}
            onChange={(v) => set({ occasion: v })}
            options={OCCASIONS.map((o) => [o, o])}
          />
          <Filter
            label="Colour"
            id="f-color"
            value={params.color}
            onChange={(v) => set({ color: v })}
            options={COLORS.map((o) => [o, o])}
          />
          <div>
            <label htmlFor="f-size" className="mb-1.5 block text-sm font-medium">
              Size
            </label>
            <Input
              id="f-size"
              key={params.size}
              defaultValue={params.size}
              placeholder="e.g. M or 40"
              className="bg-surface"
              onBlur={(e) =>
                e.target.value.trim() !== params.size && set({ size: e.target.value.trim() })
              }
            />
          </div>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Price (₹)</legend>
            <div className="flex gap-2">
              <Input
                aria-label="Minimum price"
                inputMode="numeric"
                key={`min-${params.minPrice}`}
                defaultValue={params.minPrice}
                placeholder="Min"
                className="bg-surface"
                onBlur={(e) =>
                  e.target.value !== params.minPrice &&
                  set({ minPrice: e.target.value.replace(/\D/g, '') })
                }
              />
              <Input
                aria-label="Maximum price"
                inputMode="numeric"
                key={`max-${params.maxPrice}`}
                defaultValue={params.maxPrice}
                placeholder="Max"
                className="bg-surface"
                onBlur={(e) =>
                  e.target.value !== params.maxPrice &&
                  set({ maxPrice: e.target.value.replace(/\D/g, '') })
                }
              />
            </div>
          </fieldset>
          {activeCount ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => set(Object.fromEntries(activeFilters.map((key) => [key, ''])))}
            >
              Clear all filters
            </Button>
          ) : null}
        </aside>

        <section aria-live="polite" aria-busy={isFetching}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">
              {meta ? `${meta.total} piece${meta.total === 1 ? '' : 's'}` : ' '}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="sort" className="text-sm text-ink-muted">
                Sort
              </label>
              <NativeSelect
                id="sort"
                value={params.sort || 'newest'}
                onChange={(e) => set({ sort: e.target.value })}
                className="w-48"
              >
                {SORTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          {activeCount || params.q ? (
            <ul className="mt-3 flex flex-wrap items-center gap-2" aria-label="Active filters">
              {(params.q ? ['q', ...activeFilters] : activeFilters).map((k) => (
                <li key={k}>
                  <button
                    type="button"
                    onClick={() => set({ [k]: '' })}
                    className="inline-flex min-h-8 items-center gap-1.5 border border-line bg-surface px-2.5 text-xs text-ink transition-colors hover:border-brand hover:text-brand"
                  >
                    {k === 'q' ? `“${params.q}”` : (filterLabel[k]?.(params[k]) ?? params[k])}
                    <X aria-hidden className="size-3.5" />
                    <span className="sr-only">Remove filter</span>
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => router.replace(pathname, { scroll: false })}
                  className="min-h-8 px-1 text-xs font-medium text-brand hover:underline"
                >
                  Clear all
                </button>
              </li>
            </ul>
          ) : null}

          {isPending ? (
            <ProductGridSkeleton count={6} />
          ) : isError ? (
            <EmptyState
              title="We couldn't load the collection"
              className="mt-6"
              action={<Button onClick={() => refetch()}>Try again</Button>}
            />
          ) : products.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="Nothing matches yet"
              className="mt-6"
              action={
                <Button variant="outline" onClick={() => router.replace(pathname)}>
                  Browse all pieces
                </Button>
              }
            >
              Try removing a filter or searching for something else.
            </EmptyState>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
              {meta?.totalPages > 1 ? (
                <nav
                  className="mt-8 flex items-center justify-center gap-3"
                  aria-label="Pagination"
                >
                  <Button
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => set({ page: String(page - 1) })}
                  >
                    Previous
                  </Button>
                  <span className="text-sm text-ink-muted">
                    Page {page} of {meta.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    disabled={page >= meta.totalPages}
                    onClick={() => set({ page: String(page + 1) })}
                  >
                    Next
                  </Button>
                </nav>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function Filter({ label, id, value, onChange, options }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
