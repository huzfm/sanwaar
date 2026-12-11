import { db } from './db.js';

export const payoutModel = {
  create: (data, c = db) => c.payout.create({ data }),
  findById: (id, c = db) =>
    c.payout.findUnique({
      where: { id },
      include: {
        orderItems: {
          select: {
            id: true,
            titleSnapshot: true,
            vendorPayablePaise: true,
            order: { select: { orderNumber: true } },
          },
        },
        artistBookings: { select: { id: true, bookingNumber: true, artistPayablePaise: true } },
      },
    }),
  update: (id, data, c = db) => c.payout.update({ where: { id }, data }),
  transition: (id, from, data, c = db) =>
    c.payout.updateMany({ where: { id, status: { in: from } }, data }),
  list: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.payout.findMany({ where, skip, take, orderBy: { createdAt: 'desc' } }),
      c.payout.count({ where }),
    ]),
};
