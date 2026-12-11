import { db } from './db.js';

export const consentModel = {
  createMany: (rows, c = db) => c.consent.createMany({ data: rows }),
  listForUser: (userId, c = db) =>
    c.consent.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
};

export const dataRequestModel = {
  create: (data, c = db) => c.dataRequest.create({ data }),
  findPending: (userId, type, c = db) =>
    c.dataRequest.findFirst({ where: { userId, type, status: 'PENDING' } }),
  list: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.dataRequest.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { firstName: true, lastName: true, phone: true, email: true, status: true },
          },
        },
      }),
      c.dataRequest.count({ where }),
    ]),
  findById: (id, c = db) => c.dataRequest.findUnique({ where: { id } }),
  update: (id, data, c = db) => c.dataRequest.update({ where: { id }, data }),
  dueDeletions: (before, c = db) =>
    c.dataRequest.findMany({
      where: { type: 'DELETION', status: 'PENDING', createdAt: { lt: before } },
    }),
};

/** Full export of a user's personal data (DPDP right to access). */
export const exportUserData = (userId, c = db) =>
  c.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
      createdAt: true,
      addresses: { where: { deletedAt: null } },
      orders: {
        include: {
          items: {
            select: {
              titleSnapshot: true,
              size: true,
              mode: true,
              status: true,
              unitPricePaise: true,
              rentStart: true,
              rentEnd: true,
            },
          },
        },
      },
      artistBookings: {
        select: { bookingNumber: true, startsAt: true, status: true, totalPaise: true },
      },
      reviews: true,
      wishlist: { select: { productId: true, createdAt: true } },
      consents: true,
      tickets: true,
    },
  });
