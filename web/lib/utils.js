import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merge conditional class names, resolving Tailwind conflicts. */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/** Centred page column used by the storefront header, sections and footer. */
export const pageWidth = 'mx-auto w-[min(100%_-_clamp(2.5rem,8vw,9rem),86rem)]';

/** Page column with the vertical rhythm of a storefront section. */
export const section = `${pageWidth} py-[clamp(2.2rem,4vw,4.5rem)]`;

/** Small underlined-on-hover link with a trailing arrow icon. */
export const textLink =
  'inline-flex items-center gap-[0.55rem] text-[0.85rem] font-[550] text-brand-deep underline-offset-4 hover:underline [&_svg]:size-4 [&_svg]:stroke-[1.6]';
