import { z } from 'zod';
import { PAGINATION } from '#src/config/constants.js';

/** Zod fragment for offset pagination query params, capped at MAX_LIMIT. */
export const paginationQuery = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(PAGINATION.MAX_LIMIT).default(PAGINATION.DEFAULT_LIMIT),
};

/** @param {{ page: number, limit: number }} q */
export const toSkipTake = ({ page, limit }) => ({ skip: (page - 1) * limit, take: limit });

/** @param {{ page: number, limit: number }} q @param {number} total */
export const pageMeta = ({ page, limit }, total) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});
