import { db } from './db.js';

export const cityModel = {
  list: (where = {}, c = db) =>
    c.city.findMany({
      where,
      orderBy: { name: 'asc' },
      include: { _count: { select: { serviceAreas: true } } },
    }),
  findById: (id, c = db) => c.city.findUnique({ where: { id } }),
  findBySlug: (slug, c = db) => c.city.findUnique({ where: { slug } }),
  create: (data, c = db) => c.city.create({ data }),
  update: (id, data, c = db) => c.city.update({ where: { id }, data }),
};

export const serviceAreaModel = {
  listByCity: (cityId, c = db) =>
    c.serviceArea.findMany({ where: { cityId }, orderBy: { pincode: 'asc' } }),
  findActiveByPincode: (pincode, c = db) =>
    c.serviceArea.findFirst({
      where: { pincode, active: true, city: { active: true } },
      include: { city: true },
    }),
  findById: (id, c = db) => c.serviceArea.findUnique({ where: { id } }),
  upsertMany: async (cityId, rows, c = db) => {
    for (const r of rows) {
      await c.serviceArea.upsert({
        where: { pincode: r.pincode },
        create: { cityId, ...r },
        update: { cityId, ...r },
      });
    }
  },
  update: (id, data, c = db) => c.serviceArea.update({ where: { id }, data }),
  remove: (id, c = db) => c.serviceArea.delete({ where: { id } }),
};
