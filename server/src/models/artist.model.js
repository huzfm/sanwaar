import { db } from './db.js';

export const artistModel = {
  listPublic: ({ where, skip, take, orderBy }, c = db) =>
    Promise.all([
      c.artist.findMany({
        where: { ...where, active: true },
        skip,
        take,
        orderBy,
        include: {
          city: true,
          services: { where: { active: true }, orderBy: { pricePaise: 'asc' } },
        },
      }),
      c.artist.count({ where: { ...where, active: true } }),
    ]),
  findPublicBySlug: (slug, c = db) =>
    c.artist.findFirst({
      where: { slug, active: true },
      include: {
        city: true,
        services: { where: { active: true }, orderBy: { pricePaise: 'asc' } },
      },
    }),
  findById: (id, c = db) =>
    c.artist.findUnique({
      where: { id },
      include: {
        city: true,
        services: true,
        availability: true,
        user: {
          select: {
            id: true,
            email: true,
            phone: true,
            firstName: true,
            lastName: true,
            status: true,
          },
        },
      },
    }),
  findByUserId: (userId, c = db) =>
    c.artist.findUnique({
      where: { userId },
      include: { city: true, services: true, availability: true },
    }),
  create: (data, c = db) => c.artist.create({ data }),
  update: (id, data, c = db) => c.artist.update({ where: { id }, data }),
  listAdmin: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.artist.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { city: true, _count: { select: { bookings: true, services: true } } },
      }),
      c.artist.count({ where }),
    ]),
  lock: (id, c) => c.$queryRaw`SELECT id FROM artists WHERE id = ${id}::uuid FOR UPDATE`,
};

export const artistServiceModel = {
  findActive: (id, artistId, c = db) =>
    c.artistService.findFirst({ where: { id, artistId, active: true } }),
  findForArtist: (id, artistId, c = db) => c.artistService.findFirst({ where: { id, artistId } }),
  create: (data, c = db) => c.artistService.create({ data }),
  update: (id, data, c = db) => c.artistService.update({ where: { id }, data }),
};

export const artistScheduleModel = {
  availability: (artistId, c = db) =>
    c.artistAvailability.findMany({
      where: { artistId },
      orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
    }),
  replaceAvailability: async (artistId, rows, c = db) => {
    await c.artistAvailability.deleteMany({ where: { artistId } });
    if (rows.length)
      await c.artistAvailability.createMany({ data: rows.map((r) => ({ ...r, artistId })) });
  },
  timeOffBetween: (artistId, from, to, c = db) =>
    c.artistTimeOff.findMany({ where: { artistId, startsAt: { lt: to }, endsAt: { gt: from } } }),
  listTimeOff: (artistId, c = db) =>
    c.artistTimeOff.findMany({
      where: { artistId, endsAt: { gt: new Date() } },
      orderBy: { startsAt: 'asc' },
    }),
  addTimeOff: (data, c = db) => c.artistTimeOff.create({ data }),
  removeTimeOff: (id, artistId, c = db) => c.artistTimeOff.deleteMany({ where: { id, artistId } }),
};

export const artistBookingModel = {
  create: (data, c = db) => c.artistBooking.create({ data }),
  findById: (id, c = db) =>
    c.artistBooking.findUnique({
      where: { id },
      include: {
        artist: true,
        service: true,
        customer: { select: { id: true, firstName: true, phone: true } },
      },
    }),
  findForCustomer: (id, customerId, c = db) =>
    c.artistBooking.findFirst({
      where: { id, customerId },
      include: { artist: { include: { city: true } }, service: true, payments: true },
    }),
  findForArtist: (id, artistId, c = db) =>
    c.artistBooking.findFirst({
      where: { id, artistId },
      include: { service: true, customer: { select: { firstName: true, phone: true } } },
    }),
  findByIdempotency: (customerId, idempotencyKey, c = db) =>
    c.artistBooking.findUnique({
      where: { customerId_idempotencyKey: { customerId, idempotencyKey } },
      include: { artist: { include: { city: true } }, service: true, payments: true },
    }),
  listForCustomer: ({ customerId, skip, take }, c = db) =>
    Promise.all([
      c.artistBooking.findMany({
        where: { customerId, NOT: { status: 'CANCELLED', paymentStatus: 'UNPAID' } },
        skip,
        take,
        orderBy: { startsAt: 'desc' },
        include: { artist: { include: { city: true } }, service: true },
      }),
      c.artistBooking.count({
        where: { customerId, NOT: { status: 'CANCELLED', paymentStatus: 'UNPAID' } },
      }),
    ]),
  listForArtist: ({ artistId, where = {}, skip, take }, c = db) =>
    Promise.all([
      c.artistBooking.findMany({
        where: { ...where, artistId, paymentStatus: { not: 'UNPAID' } },
        skip,
        take,
        orderBy: { startsAt: 'asc' },
        include: { service: true, customer: { select: { firstName: true } } },
      }),
      c.artistBooking.count({ where: { ...where, artistId, paymentStatus: { not: 'UNPAID' } } }),
    ]),
  listAdmin: ({ where, skip, take }, c = db) =>
    Promise.all([
      c.artistBooking.findMany({
        where,
        skip,
        take,
        orderBy: { startsAt: 'desc' },
        include: {
          artist: { select: { displayName: true } },
          service: { select: { name: true } },
          customer: { select: { firstName: true, lastName: true, phone: true } },
        },
      }),
      c.artistBooking.count({ where }),
    ]),
  activeBetween: (artistId, from, to, c = db) =>
    c.artistBooking.findMany({
      where: {
        artistId,
        status: { in: ['PENDING', 'CONFIRMED'] },
        startsAt: { lt: to },
        blockedUntil: { gt: from },
      },
      select: {
        startsAt: true,
        blockedUntil: true,
        status: true,
        holdExpiresAt: true,
        paymentStatus: true,
      },
    }),
  update: (id, data, c = db) => c.artistBooking.update({ where: { id }, data }),
  transition: (id, from, data, c = db) =>
    c.artistBooking.updateMany({ where: { id, status: { in: from } }, data }),
  expiredUnpaid: (c = db) =>
    c.artistBooking.findMany({
      where: { status: 'PENDING', paymentStatus: 'UNPAID', holdExpiresAt: { lt: new Date() } },
      select: { id: true },
    }),
  /** Unpaid artist earnings: completed / no-show bookings, plus retained amounts of late cancellations. */
  payableForArtist: (artistId, c = db) =>
    c.artistBooking.findMany({
      where: {
        artistId,
        payoutId: null,
        razorpayTransferId: null,
        artistPayablePaise: { gt: 0 },
        OR: [
          { status: { in: ['COMPLETED', 'NO_SHOW'] } },
          { status: 'CANCELLED', paymentStatus: { in: ['PAID', 'PARTIALLY_REFUNDED'] } },
        ],
      },
    }),
};
