'use client';

import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, qs } from '@/lib/api';

/** Paginated list with filters held in component state. */
export function useList(key, path, initialFilters = {}) {
  const [filters, setFilters] = useState({ page: 1, limit: 25, ...initialFilters });
  const query = useQuery({
    queryKey: [key, filters],
    queryFn: () => api(`${path}${qs(filters)}`, { withMeta: true }),
    placeholderData: keepPreviousData,
  });
  return {
    rows: query.data?.data,
    meta: query.data?.meta,
    loading: query.isPending,
    error: query.error,
    filters,
    setFilter: (k, v) => setFilters((f) => ({ ...f, [k]: v, page: 1 })),
    setPage: (page) => setFilters((f) => ({ ...f, page })),
    refetch: query.refetch,
  };
}

/** Mutation that toasts, then invalidates the given query key prefixes. */
export function useAction(fn, { success, invalidate = [], onSuccess } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data, vars) => {
      if (success) toast.success(typeof success === 'function' ? success(data, vars) : success);
      for (const k of invalidate) qc.invalidateQueries({ queryKey: [k] });
      onSuccess?.(data, vars);
    },
    onError: (e) =>
      toast.error(e.details?.[0] ? `${e.details[0].path}: ${e.details[0].message}` : e.message),
  });
}

export const errorFor = (mutation, field) =>
  mutation.error?.details?.find((d) => d.path === field)?.message;
