import { db, transaction } from '#src/models/db.js';
import { orderModel, orderItemModel } from '#src/models/order.model.js';
import { artistBookingModel } from '#src/models/artist.model.js';
import { otpModel } from '#src/models/otp.model.js';
import { refreshTokenModel } from '#src/models/refreshToken.model.js';
import { idempotencyModel } from '#src/models/idempotency.model.js';
import { orderService, transitionItem, syncOrderStatus } from '#src/services/order.service.js';
import { artistBookingService } from '#src/services/artistBooking.service.js';
import { deliveryService } from '#src/services/delivery.service.js';
import { notificationService } from '#src/services/notification.service.js';
import { uploadService } from '#src/services/upload.service.js';
import { privacyService } from '#src/services/privacy.service.js';
import { settingsService } from '#src/services/settings.service.js';
import { getQueue, QUEUE } from './queues.js';
import { addDays, toIstYmd } from '#src/utils/dates.js';

/** Safety net for holds whose delayed job was lost (e.g. Redis flush). */
async function sweepHolds() {
  for (const o of await orderModel.expiredUnpaid())
    await orderService
      .expireHold(o.id)
      .catch(() => {});
  for (const b of await artistBookingModel.expiredUnpaid())
    await artistBookingService
      .expireHold(b.id)
      .catch(() => {});
}

/** Schedule return pickups for rentals ending within 24h; close purchase return windows. */
async function opsTick() {
  const due = await orderItemModel.dueForReturn(addDays(new Date(), 1));
  const byOrder = new Map();
  for (const i of due) byOrder.set(i.orderId, [...(byOrder.get(i.orderId) ?? []), i]);
  for (const [orderId, items] of byOrder) {
    try {
      const order = items[0].order;
      await transaction(async (tx) => {
        for (const item of items) await transitionItem(tx, item, 'RETURN_SCHEDULED', 'SYSTEM');
        await deliveryService.createReturnPickup(
          tx,
          order,
          items,
          new Date(Math.min(...items.map((i) => i.rentEnd.getTime()))),
        );
        await syncOrderStatus(tx, orderId);
      });
      await notificationService.notify({
        userId: order.customerId,
        template: 'RETURN_SCHEDULED',
        data: { orderNumber: order.orderNumber, date: toIstYmd(items[0].rentEnd) },
        channels: ['SMS', 'IN_APP'],
      });
    } catch {
      // best effort
    }
  }

  const closed = await orderItemModel.buyItemsPastReturnWindow();
  const released = [];
  for (const item of closed) {
    try {
      await transaction(async (tx) => {
        await transitionItem(tx, item, 'COMPLETED', 'SYSTEM', { note: 'Return window closed' });
        await syncOrderStatus(tx, item.orderId);
      });
      released.push(item.id);
    } catch {
      // best effort
    }
  }
  if (released.length)
    await getQueue(QUEUE.PAYOUTS).add('release-transfers', { orderItemIds: released });
}

async function maintenance() {
  const privacy = await settingsService.get('privacy');
  await otpModel.purgeOlderThan(addDays(new Date(), -privacy.otpRetentionDays));
  await refreshTokenModel.purgeExpired(addDays(new Date(), -30));
  await idempotencyModel.purgeOlderThan(addDays(new Date(), -7));
  await db.rentalBlock.updateMany({
    where: { status: 'HELD', heldUntil: { lt: addDays(new Date(), -1) } },
    data: { status: 'RELEASED' },
  });
  await uploadService.purgeExpired();
  await privacyService.processDueDeletions();
}

export async function processSchedulerJob(job) {
  if (job.name === 'sweep-holds') return sweepHolds();
  if (job.name === 'ops-tick') return opsTick();
  if (job.name === 'maintenance') return maintenance();
  return null;
}

/** Register repeatable jobs (idempotent: same scheduler ids are upserted). */
export async function registerSchedules() {
  const q = getQueue(QUEUE.SCHEDULER);
  await q.upsertJobScheduler('sweep-holds', { every: 5 * 60_000 }, { name: 'sweep-holds' });
  await q.upsertJobScheduler('ops-tick', { every: 30 * 60_000 }, { name: 'ops-tick' });
  await q.upsertJobScheduler(
    'maintenance',
    { pattern: '30 3 * * *', tz: 'Asia/Kolkata' },
    { name: 'maintenance' },
  );
}
