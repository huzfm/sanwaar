'use client';

import { useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasSessionHint } from '@/lib/api';

/** True after mount when the session hint cookie exists (avoids hydration mismatch). */
const noopSubscribe = () => () => {};
export function useHasSession() {
  return useSyncExternalStore(
    noopSubscribe,
    () => hasSessionHint('web'),
    () => false,
  );
}

/** Signed-in customer, or null. Only calls the API when a session hint exists. */
export function useMe() {
  const has = useHasSession();
  return useQuery({
    queryKey: ['me'],
    queryFn: () => api('/auth/me').catch((e) => (e.status === 401 ? null : Promise.reject(e))),
    enabled: has,
    staleTime: 5 * 60_000,
  });
}

export function useCart({ enabled = true } = {}) {
  const has = useHasSession();
  return useQuery({ queryKey: ['cart'], queryFn: () => api('/cart'), enabled: has && enabled });
}

export function useWishlistIds() {
  const has = useHasSession();
  return useQuery({
    queryKey: ['wishlist-ids'],
    queryFn: () => api('/wishlist/ids'),
    enabled: has,
    staleTime: 60_000,
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      qc.clear();
      router.replace('/');
      router.refresh();
    },
  });
}
