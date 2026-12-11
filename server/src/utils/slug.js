import { randomBytes } from 'node:crypto';

export const slugify = (/** @type {string} */ s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

/** Slug with a short random suffix so it is unique without a lookup. */
export const uniqueSlug = (/** @type {string} */ s) =>
  `${slugify(s) || 'item'}-${randomBytes(3).toString('hex')}`;
