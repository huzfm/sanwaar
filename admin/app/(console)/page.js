'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { homeFor, useStaff } from '@/hooks/use-staff';

/** Root: send each role to its home. */
export default function Home() {
  const router = useRouter();
  const { data: me } = useStaff();
  useEffect(() => {
    if (me) router.replace(homeFor(me.role));
  }, [me, router]);
  return null;
}
