import { Suspense } from 'react';
import { Shell, ShellSkeleton } from '@/components/site/shell';

export default function ConsoleLayout({ children }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
