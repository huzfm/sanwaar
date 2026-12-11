import Link from 'next/link';
import { cn } from '@/lib/utils';

export function Stat({ label, value, href, tone = 'default', hint }) {
  const tones = {
    default: 'border-line',
    warn: 'border-marigold/60 bg-marigold-tint/40',
    danger: 'border-danger/30 bg-danger-tint/40',
    ok: 'border-emerald/30 bg-emerald-tint/40',
  };
  const body = (
    <>
      <p className="text-[0.7rem] leading-snug font-medium tracking-wide text-ink-muted uppercase sm:text-xs">
        {label}
      </p>
      <p className="mt-1 text-2xl font-medium tabular-nums text-ink sm:text-3xl">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-ink-muted">{hint}</p> : null}
    </>
  );
  const cls = cn(
    'block min-w-0 border-l-2 bg-surface px-3.5 py-3 sm:px-5 sm:py-4',
    tones[tone],
    href && 'transition-shadow hover:shadow-soft',
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
