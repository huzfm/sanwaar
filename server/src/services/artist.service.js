import { ROLES } from '#src/config/permissions.js';
import {
  artistModel,
  artistServiceModel,
  artistScheduleModel,
  artistBookingModel,
} from '#src/models/artist.model.js';
import { cityModel } from '#src/models/city.model.js';
import { transaction } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { uniqueSlug } from '#src/utils/slug.js';
import { addDays, istDayStart, istMinuteOfDay, istWeekday, toIstYmd } from '#src/utils/dates.js';
import { staffService } from './staff.service.js';
import { uploadService } from './upload.service.js';
import { settingsService } from './settings.service.js';
import { auditService, AUDIT } from './audit.service.js';

const fmtTime = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const liveBooking = (b, now) =>
  b.status === 'CONFIRMED' ||
  b.paymentStatus !== 'UNPAID' ||
  !b.holdExpiresAt ||
  b.holdExpiresAt > now;

export const artistService = {
  // ─────────────── public ───────────────

  listPublic: ({ city, type, q, skip, take, sort }) =>
    artistModel.listPublic({
      where: {
        city: { active: true, ...(city ? { slug: city } : {}) },
        ...(type ? { type: { in: [type, 'BOTH'] } } : {}),
        ...(q ? { displayName: { contains: q, mode: 'insensitive' } } : {}),
      },
      orderBy:
        sort === 'rating'
          ? [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }]
          : [{ ratingCount: 'desc' }, { createdAt: 'asc' }],
      skip,
      take,
    }),

  async getPublic(slug) {
    const a = await artistModel.findPublicBySlug(slug);
    if (!a) throw ApiError.notFound('Artist not found');
    return a;
  },

  /**
   * Free start times for a service on an IST date: inside weekly hours, not in time off,
   * not overlapping live bookings (+ the artist's buffer), and respecting lead/advance limits.
   */
  async slots(artistId, serviceId, ymd) {
    const artist = await artistModel.findById(artistId);
    if (!artist?.active) throw ApiError.notFound('Artist not found');
    const service = await artistServiceModel.findActive(serviceId, artistId);
    if (!service) throw ApiError.notFound('Service not found');
    const cfg = await settingsService.get('artist');
    const now = new Date();
    const dayStart = istDayStart(ymd);
    if (dayStart > addDays(istDayStart(toIstYmd(now)), cfg.maxAdvanceDays)) return [];
    const weekday = istWeekday(new Date(dayStart.getTime() + 12 * 3600_000));
    const windows = artist.availability.filter((w) => w.weekday === weekday);
    if (!windows.length) return [];

    const dayEnd = addDays(dayStart, 1);
    const [bookings, timeOff] = await Promise.all([
      artistBookingModel.activeBetween(
        artistId,
        dayStart,
        new Date(dayEnd.getTime() + artist.bufferMinutes * 60_000),
      ),
      artistScheduleModel.timeOffBetween(artistId, dayStart, dayEnd),
    ]);
    const busy = [
      ...bookings
        .filter((b) => liveBooking(b, now))
        .map((b) => [b.startsAt.getTime(), b.blockedUntil.getTime()]),
      ...timeOff.map((t) => [t.startsAt.getTime(), t.endsAt.getTime()]),
    ];
    const earliest = now.getTime() + cfg.minLeadHours * 3600_000;
    const out = [];
    for (const w of windows) {
      for (
        let m = w.startMinute;
        m + service.durationMinutes <= w.endMinute;
        m += cfg.slotIntervalMinutes
      ) {
        const s = istMinuteOfDay(ymd, m).getTime();
        const blockedUntil = s + (service.durationMinutes + artist.bufferMinutes) * 60_000;
        if (s < earliest) continue;
        if (busy.some(([bs, be]) => bs < blockedUntil && be > s)) continue;
        out.push({ startsAt: new Date(s).toISOString(), time: fmtTime(m) });
      }
    }
    return out;
  },

  // ─────────────── admin ───────────────

  listAdmin: (args) => artistModel.listAdmin(args),

  async getAdmin(id) {
    const a = await artistModel.findById(id);
    if (!a) throw ApiError.notFound('Artist not found');
    return a;
  },

  /** Admin creates the artist's login (temporary password, forced change) and profile together. */
  async create(actor, input, ctx) {
    const city = await cityModel.findById(input.cityId);
    if (!city) throw ApiError.validation([{ path: 'cityId', message: 'Unknown city' }]);
    return transaction(async (tx) => {
      const { user, temporaryPassword } = await staffService.create(
        actor,
        {
          role: ROLES.ARTIST,
          email: input.email,
          phone: input.phone,
          firstName: input.firstName,
          lastName: input.lastName,
        },
        ctx,
        tx,
      );
      const artist = await artistModel.create(
        {
          userId: user.id,
          slug: uniqueSlug(input.displayName),
          displayName: input.displayName,
          type: input.type,
          bio: input.bio ?? null,
          cityId: city.id,
          travelRadiusKm: input.travelRadiusKm ?? 15,
          servicePincodes: input.servicePincodes ?? [],
          studioAddress: input.studioAddress ?? undefined,
          bufferMinutes: input.bufferMinutes ?? 60,
          travelFeePaise: input.travelFeePaise ?? 0,
          commissionBps: input.commissionBps ?? null,
        },
        tx,
      );
      await auditService.record(
        {
          ...ctx,
          action: AUDIT.ARTIST_CHANGED,
          entityType: 'artist',
          entityId: artist.id,
          metadata: { created: true },
        },
        tx,
      );
      return { artist, temporaryPassword };
    });
  },

  async updateAdmin(id, patch, ctx) {
    await this.getAdmin(id);
    const a = await artistModel.update(id, patch);
    await auditService.record({
      ...ctx,
      action: AUDIT.ARTIST_CHANGED,
      entityType: 'artist',
      entityId: id,
      metadata: { patch },
    });
    return a;
  },

  async addService(artistId, input, ctx) {
    await this.getAdmin(artistId);
    const s = await artistServiceModel.create({ ...input, artistId });
    await auditService.record({
      ...ctx,
      action: AUDIT.ARTIST_CHANGED,
      entityType: 'artist_service',
      entityId: s.id,
      metadata: { created: input },
    });
    return s;
  },

  async updateService(artistId, serviceId, patch, ctx) {
    const s = await artistServiceModel.findForArtist(serviceId, artistId);
    if (!s) throw ApiError.notFound('Service not found');
    const updated = await artistServiceModel.update(serviceId, patch);
    await auditService.record({
      ...ctx,
      action: AUDIT.ARTIST_CHANGED,
      entityType: 'artist_service',
      entityId: serviceId,
      metadata: { patch },
    });
    return updated;
  },

  // ─────────────── artist self-service (scoped by user id) ───────────────

  async forUser(userId) {
    const a = await artistModel.findByUserId(userId);
    if (!a) throw ApiError.forbidden('No artist profile for this account');
    return a;
  },

  async updateOwnProfile(userId, { bio, travelRadiusKm, portfolioUploadIds, removePortfolioUrls }) {
    const a = await this.forUser(userId);
    const data = {};
    if (bio !== undefined) data.bio = bio;
    if (travelRadiusKm !== undefined) data.travelRadiusKm = travelRadiusKm;
    let portfolio = Array.isArray(a.portfolio) ? [...a.portfolio] : [];
    if (removePortfolioUrls?.length)
      portfolio = portfolio.filter((p) => !removePortfolioUrls.includes(p.url));
    if (portfolioUploadIds?.length) {
      const ups = await uploadService.claim(userId, portfolioUploadIds, 'ARTIST_PORTFOLIO');
      portfolio.push(
        ...ups.map((u) => ({
          url: uploadService.publicUrl(u.finalKey),
          width: u.width,
          height: u.height,
        })),
      );
      await uploadService.markAttached(ups.map((u) => u.id));
    }
    if (portfolio.length > 30) throw ApiError.badRequest('Portfolio can have at most 30 images');
    data.portfolio = portfolio;
    return artistModel.update(a.id, data);
  },

  async setAvailability(userIdOrNull, artistId, rows) {
    const a = userIdOrNull ? await this.forUser(userIdOrNull) : await this.getAdmin(artistId);
    for (const r of rows) {
      if (r.endMinute <= r.startMinute)
        throw ApiError.validation([{ path: 'availability', message: 'End must be after start' }]);
    }
    await transaction((tx) => artistScheduleModel.replaceAvailability(a.id, rows, tx));
    return artistScheduleModel.availability(a.id);
  },

  async addTimeOff(userId, { startsAt, endsAt, reason }) {
    const a = await this.forUser(userId);
    if (new Date(endsAt) <= new Date(startsAt))
      throw ApiError.badRequest('End must be after start');
    const clash = await artistBookingModel.activeBetween(
      a.id,
      new Date(startsAt),
      new Date(endsAt),
    );
    if (clash.some((b) => b.status === 'CONFIRMED'))
      throw ApiError.conflict(
        'You have confirmed bookings in this period. Contact Sanwaar support.',
      );
    return artistScheduleModel.addTimeOff({
      artistId: a.id,
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      reason: reason ?? null,
    });
  },

  async listTimeOff(userId) {
    const a = await this.forUser(userId);
    return artistScheduleModel.listTimeOff(a.id);
  },

  async removeTimeOff(userId, id) {
    const a = await this.forUser(userId);
    const r = await artistScheduleModel.removeTimeOff(id, a.id);
    if (r.count === 0) throw ApiError.notFound('Not found');
  },
};
