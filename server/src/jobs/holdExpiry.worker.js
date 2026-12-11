import { orderService } from '#src/services/order.service.js';
import { artistBookingService } from '#src/services/artistBooking.service.js';

/** Release checkouts / bookings that were not paid within the hold window. */
export async function processHoldExpiry(job) {
  if (job.name === 'order') return orderService.expireHold(job.data.orderId);
  if (job.name === 'booking') return artistBookingService.expireHold(job.data.bookingId);
  return null;
}
