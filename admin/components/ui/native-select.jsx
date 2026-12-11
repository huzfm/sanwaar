import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Styled native <select>: fully accessible and keyboard friendly on mobile. */
function NativeSelect({ className, children, ...props }) {
  return (
    <div className={cn('relative', className)}>
      <select
        data-slot="select"
        className="h-10 w-full appearance-none rounded-md border border-input bg-surface pr-8 pl-3 text-base disabled:bg-muted disabled:text-muted-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-ink-muted"
        aria-hidden
      />
    </div>
  );
}

export { NativeSelect };
