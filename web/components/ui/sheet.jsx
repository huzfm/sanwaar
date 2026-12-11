'use client';

import * as React from 'react';
import { Dialog as D } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const Sheet = D.Root;
const SheetTrigger = D.Trigger;
const SheetClose = D.Close;

/** Full-height panel that slides in from the right edge. */
function SheetContent({ className, children, title, description, footer, ...props }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <D.Content
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-[min(100%,27rem)] flex-col bg-ivory shadow-[-24px_0_60px_-30px_rgb(55_39_28/0.45)] outline-none data-[state=closed]:animate-out data-[state=closed]:duration-300 data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:duration-400 data-[state=open]:slide-in-from-right',
          className,
        )}
        {...props}
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-5">
          <div>
            <D.Title className="font-serif text-2xl text-brand-deep">{title}</D.Title>
            {description ? (
              <D.Description className="mt-0.5 text-sm text-ink-muted">{description}</D.Description>
            ) : (
              <D.Description className="sr-only">{title}</D.Description>
            )}
          </div>
          <D.Close
            className="-mr-2 grid size-11 place-items-center rounded-full text-ink-muted transition-colors hover:bg-blush hover:text-brand-deep focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            aria-label="Close"
          >
            <X className="size-5 stroke-[1.6]" />
          </D.Close>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-6">{children}</div>
        {footer ? <div className="border-t border-line bg-surface px-6 py-4">{footer}</div> : null}
      </D.Content>
    </D.Portal>
  );
}

export { Sheet, SheetTrigger, SheetClose, SheetContent };
