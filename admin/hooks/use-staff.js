'use client';

import { useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasSessionHint } from '@/lib/api';

const noop = () => () => {};
export const useHasSession = () =>
  useSyncExternalStore(
    noop,
    () => hasSessionHint('admin'),
    () => false,
  );

/** Signed-in staff/vendor/artist/executive. */
export function useStaff() {
  return useQuery({
    queryKey: ['staff-me'],
    queryFn: () => api('/staff-auth/me'),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useStaffLogout() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => api('/staff-auth/logout', { method: 'POST' }),
    onSettled: () => {
      qc.clear();
      router.replace('/login');
    },
  });
}

export const isOps = (role) => ['MANAGER', 'ADMIN', 'SUPER_ADMIN'].includes(role);
export const isAdmin = (role) => ['ADMIN', 'SUPER_ADMIN'].includes(role);

/** Where each role lands after sign-in. */
export const homeFor = (role) =>
  ({ VENDOR: '/vendor', ARTIST: '/artist', DELIVERY_EXECUTIVE: '/delivery' })[role] ?? '/dashboard';
