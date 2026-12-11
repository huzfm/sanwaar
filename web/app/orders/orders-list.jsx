'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate, formatPaise, humanize, statusVariant } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/site/empty-state';

export function OrdersList() {
  const [page, setPage] = useState(1);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['orders', page],
    queryFn: () => api(`/orders?page=${page}&limit=10`, { withMeta: true }),
  });
  if (isPending)
    return (
      <div className="mt-6 space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-lg bg-blush" />
        ))}
      </div>
    );
  if (isError)
    return (
      <EmptyState
        className="mt-6"
        title="We couldn't load your orders"
        action={<Button onClick={() => refetch()}>Try again</Button>}
      />
    );
  if (!data.data.length)
    return (
      <EmptyState
        className="mt-6"
        icon={Package}
        title="No orders yet"
        action={
          <Button asChild>
            <Link href="/shop">Start shopping</Link>
          </Button>
        }
      />
    );

  return (
    <>
      <ul className="mt-6 space-y-3">
        {data.data.map((o) => (
          <li key={o.id}>
            <Link
              href={`/orders/${o.id}`}
              className="flex gap-4 rounded-lg border border-line bg-surface p-4 hover:border-gold hover:shadow-soft"
            >
              <div className="flex -space-x-6">
                {o.items.slice(0, 3).map((i) => (
                  <div
                    key={i.id}
                    className="relative aspect-4/5 w-16 overflow-hidden rounded-lg border-2 border-surface bg-blush"
                  >
                    {i.imageUrl ? (
                      <Image src={i.imageUrl} alt="" fill sizes="64px" className="object-cover" />
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">Order {o.orderNumber}</p>
                  <Badge variant={statusVariant(o.status)}>{humanize(o.status)}</Badge>
                </div>
                <p className="mt-1 line-clamp-1 text-sm text-ink-muted">
                  {o.items.map((i) => i.title).join(', ')}
                </p>
                <p className="mt-1 text-sm">
                  {formatPaise(o.totalPaise)} · {formatDate(o.placedAt ?? o.createdAt)}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {data.meta.totalPages > 1 ? (
        <nav className="mt-6 flex justify-center gap-3" aria-label="Pagination">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={page >= data.meta.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      ) : null}
    </>
  );
}
