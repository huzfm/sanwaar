import { AsyncLocalStorage } from 'node:async_hooks';

/** Per-request context (request id, later the authenticated user) available anywhere via ALS. */
export const requestContext = new AsyncLocalStorage();

/** @returns {{ requestId?: string, userId?: string } | undefined} */
export const getContext = () => requestContext.getStore();
