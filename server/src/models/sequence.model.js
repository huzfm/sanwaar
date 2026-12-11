import { db } from './db.js';

/** Atomic counters for human-readable numbers (orders, invoices, bookings, vendor codes). */
export const sequenceModel = {
  async next(name, c = db) {
    const rows = await c.$queryRaw`
      INSERT INTO sequences (name, value) VALUES (${name}, 1)
      ON CONFLICT (name) DO UPDATE SET value = sequences.value + 1
      RETURNING value`;
    return Number(rows[0].value);
  },
};
