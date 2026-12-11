'use client';

import { useMemo } from 'react';
import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table';
import { Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const features = tableFeatures({});
const helper = createColumnHelper();
const EMPTY = [];

/**
 * Server-paginated table (TanStack Table v9, core features only; sorting/filtering happen in the API).
 * @param {{ columns: { id: string, header: string, cell: (row: any) => any, className?: string }[], rows?: any[],
 *   loading?: boolean, error?: Error|null, onRowClick?: (row: any) => void, meta?: { page: number, totalPages: number, total: number },
 *   onPage?: (p: number) => void, empty?: string }} props
 */
export function DataTable({
  columns,
  rows,
  loading,
  error,
  onRetry,
  onRowClick,
  meta,
  onPage,
  empty = 'Nothing here yet.',
}) {
  const defs = useMemo(
    () =>
      columns.map((c) =>
        helper.display({
          id: c.id,
          header: c.header,
          cell: ({ row }) => c.cell(row.original),
          meta: { className: c.className },
        }),
      ),
    [columns],
  );
  const table = useTable({
    features,
    columns: defs,
    data: rows ?? EMPTY,
    getRowId: (r, i) => r.id ?? String(i),
  });

  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface">
      <div
        role="region"
        aria-label="Results table"
        tabIndex={0}
        className="overflow-x-auto overscroll-x-contain focus-visible:-outline-offset-2"
      >
        <table aria-busy={loading} className="w-full min-w-168 text-sm tabular-nums">
          <thead className="bg-muted">
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {g.headers.map((h) => (
                  <th
                    key={h.id}
                    scope="col"
                    className={cn(
                      'px-3 py-2.5 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-ink-muted uppercase',
                      h.column.columnDef.meta?.className,
                    )}
                  >
                    {h.isPlaceholder ? null : <table.FlexRender header={h} />}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }, (_, i) => (
                <tr key={i} className="border-t border-line">
                  <td colSpan={columns.length} className="px-3 py-3">
                    <div className="h-4 animate-pulse rounded bg-muted" />
                  </td>
                </tr>
              ))
            ) : error ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-10 text-center text-danger-ink"
                  role="alert"
                >
                  <p>{error.message}</p>
                  {onRetry && (
                    <Button size="sm" variant="outline" className="mt-3" onClick={() => onRetry()}>
                      Try again
                    </Button>
                  )}
                </td>
              </tr>
            ) : !rows?.length ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-12 text-center text-ink-muted">
                  <Inbox className="mx-auto mb-2 size-6" aria-hidden /> {empty}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    'border-t border-line',
                    onRowClick && 'cursor-pointer hover:bg-accent focus-within:bg-accent',
                  )}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  onKeyDown={
                    onRowClick ? (e) => e.key === 'Enter' && onRowClick(row.original) : undefined
                  }
                  tabIndex={onRowClick ? 0 : undefined}
                >
                  {row.getAllCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={cn(
                        'px-3 py-3 align-middle',
                        cell.column.columnDef.meta?.className,
                      )}
                    >
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {meta && meta.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-sm text-ink-muted">
          <span>{meta.total} total</span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={meta.page <= 1}
              onClick={() => onPage?.(meta.page - 1)}
            >
              Previous
            </Button>
            <span>
              {meta.page} / {meta.totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={meta.page >= meta.totalPages}
              onClick={() => onPage?.(meta.page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
