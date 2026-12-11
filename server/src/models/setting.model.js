import { db } from './db.js';

export const settingModel = {
  findAll: (c = db) => c.setting.findMany({ orderBy: { key: 'asc' } }),
  findByKey: (key, c = db) => c.setting.findUnique({ where: { key } }),
  upsert: (key, value, updatedById, c = db) =>
    c.setting.upsert({
      where: { key },
      create: { key, value, updatedById },
      update: { value, updatedById },
    }),
};
