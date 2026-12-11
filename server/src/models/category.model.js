import { db } from './db.js';

export const categoryModel = {
  listActive: (c = db) =>
    c.category.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
  listAll: (c = db) => c.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
  findById: (id, c = db) => c.category.findUnique({ where: { id } }),
  findBySlug: (slug, c = db) => c.category.findUnique({ where: { slug } }),
  create: (data, c = db) => c.category.create({ data }),
  update: (id, data, c = db) => c.category.update({ where: { id }, data }),
};
