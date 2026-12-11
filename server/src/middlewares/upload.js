import express from 'express';

/** Raw body parser for the dev-only local storage PUT endpoint (max 10 MB, any content type). */
export const rawUpload = express.raw({ type: () => true, limit: '10mb' });

/** Raw JSON body for webhook signature verification. */
export const rawJson = express.raw({ type: 'application/json', limit: '1mb' });
