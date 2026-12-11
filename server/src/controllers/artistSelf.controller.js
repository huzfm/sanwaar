import { artistService } from '#src/services/artist.service.js';
import { artistBookingService } from '#src/services/artistBooking.service.js';
import { payoutModel } from '#src/models/payout.model.js';
import { serializeArtistDetail } from '#src/serializers/public.serializer.js';
import { serializePayout } from '#src/serializers/vendor.serializer.js';
import { pageMeta } from '#src/utils/pagination.js';
import { sendSuccess } from '#src/utils/response.js';
import { ctx, ok, page, p, q } from './helpers.js';

/** Booking view for the artist: customer first name, and contact/address only once confirmed. */
const bookingForArtist = (b) => ({
  id: b.id,
  bookingNumber: b.bookingNumber,
  status: b.status,
  startsAt: b.startsAt,
  endsAt: b.endsAt,
  locationType: b.locationType,
  service: b.service ? { name: b.service.name, durationMinutes: b.service.durationMinutes } : null,
  customer: {
    firstName: b.customer?.firstName ?? 'Customer',
    phone: b.status === 'CONFIRMED' ? (b.customer?.phone ?? null) : null,
  },
  address:
    b.status === 'CONFIRMED'
      ? b.address
      : b.address
        ? { city: b.address.city, pincode: b.address.pincode }
        : null,
  notes: b.notes,
  artistPayablePaise: b.artistPayablePaise,
});

export const artistSelfController = {
  profile: async (req, res) => {
    const a = await artistService.forUser(req.user.id);
    ok(res, {
      ...serializeArtistDetail(a),
      availability: a.availability,
      servicePincodes: a.servicePincodes,
      bufferMinutes: a.bufferMinutes,
    });
  },
  updateProfile: async (req, res) => {
    await artistService.updateOwnProfile(req.user.id, req.body);
    const a = await artistService.forUser(req.user.id);
    ok(res, serializeArtistDetail(a));
  },
  setAvailability: async (req, res) =>
    ok(res, await artistService.setAvailability(req.user.id, null, req.body.availability)),
  timeOff: async (req, res) => ok(res, await artistService.listTimeOff(req.user.id)),
  addTimeOff: async (req, res) =>
    ok(res, await artistService.addTimeOff(req.user.id, req.body), 201),
  removeTimeOff: async (req, res) => {
    await artistService.removeTimeOff(req.user.id, p(req).id);
    ok(res, { removed: true });
  },
  bookings: async (req, res) => {
    const a = await artistService.forUser(req.user.id);
    const now = new Date();
    const where = q(req).scope === 'past' ? { startsAt: { lt: now } } : { startsAt: { gte: now } };
    const [rows, total] = await artistBookingService.listForArtist(a.id, { where, ...page(req) });
    sendSuccess(res, rows.map(bookingForArtist), 200, pageMeta(q(req), total));
  },
  booking: async (req, res) => {
    const a = await artistService.forUser(req.user.id);
    ok(res, bookingForArtist(await artistBookingService.getForArtist(a.id, p(req).id)));
  },
  finish: async (req, res) => {
    const a = await artistService.forUser(req.user.id);
    await artistBookingService.finish(
      p(req).id,
      { outcome: req.body.outcome, artistId: a.id },
      ctx(req),
    );
    ok(res, bookingForArtist(await artistBookingService.getForArtist(a.id, p(req).id)));
  },
  payouts: async (req, res) => {
    const a = await artistService.forUser(req.user.id);
    const [rows, total] = await payoutModel.list({
      where: { payeeType: 'ARTIST', payeeId: a.id },
      ...page(req),
    });
    sendSuccess(res, rows.map(serializePayout), 200, pageMeta(q(req), total));
  },
};
