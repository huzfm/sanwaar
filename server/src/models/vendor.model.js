import { db } from './db.js';

export const vendorModel = {
  findById: (id, c = db) =>
    c.vendor.findUnique({ where: { id }, include: { city: true, kyc: true, user: true } }),
  findByUserId: (userId, c = db) =>
    c.vendor.findUnique({ where: { userId }, include: { city: true, kyc: true } }),
  create: (data, c = db) => c.vendor.create({ data }),
  update: (id, data, c = db) => c.vendor.update({ where: { id }, data }),
  list: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.vendor.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          city: true,
          kyc: { select: { status: true } },
          _count: { select: { products: true } },
        },
      }),
      c.vendor.count({ where }),
    ]),
};

export const vendorKycModel = {
  findByVendor: (vendorId, c = db) => c.vendorKyc.findUnique({ where: { vendorId } }),
  upsert: (vendorId, data, c = db) =>
    c.vendorKyc.upsert({ where: { vendorId }, create: { vendorId, ...data }, update: data }),
};
