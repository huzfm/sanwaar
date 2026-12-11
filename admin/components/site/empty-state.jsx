import { cn } from '@/lib/utils';

export function EmptyState({ icon: Icon, title, children, action, className }) {
  return (
    <div
      className={cn(
        'mx-auto flex max-w-md flex-col items-center border-y border-line px-6 py-12 text-center',
        className,
      )}
    >
      {Icon ? <Icon className="mb-4 size-6 text-brand" aria-hidden /> : null}
      <h2 className="font-serif text-xl text-brand-deep">{title}</h2>
      {children ? <div className="mt-2 text-sm text-ink-muted">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
