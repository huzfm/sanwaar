import { db } from './db.js';

export const healthModel = {
  /** Cheap round-trip to confirm the database answers. */
  pingDatabase: () => db.$queryRaw`SELECT 1`,
};
