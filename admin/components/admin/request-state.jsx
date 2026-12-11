import { Button } from '@/components/ui/button';

export function WorkspaceLoading({ label }) {
  return (
    <section role="status" aria-label={`Loading ${label}`} className="space-y-5">
      <div className="h-8 w-48 animate-pulse rounded bg-muted" />
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="space-y-4 border-t border-line py-5">
            {['w-1/3', 'w-full', 'w-2/3'].map((w) => (
              <div key={w} className={`h-4 animate-pulse rounded bg-muted ${w}`} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
export function WorkspaceError({ label, error, retry }) {
  return (
    <section className="max-w-lg border-y border-line py-6">
      <h2 className="text-xl">Couldn’t load {label}</h2>
      <p role="alert" className="my-3 text-sm text-ink-muted">
        {error?.message || 'Check your connection and try again.'}
      </p>
      <Button variant="outline" onClick={() => retry()}>
        Try again
      </Button>
    </section>
  );
}
