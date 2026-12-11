import { TEMPLATES } from '#src/config/notificationTemplates.js';
import { notificationModel } from '#src/models/notification.model.js';
import { userModel } from '#src/models/user.model.js';
import { getQueue, QUEUE } from '#src/jobs/queues.js';
import { logger } from '#src/utils/logger.js';

/**
 * Queue-based notifications. In-app rows are written immediately; SMS/WhatsApp/email are
 * delivered by the notifications worker. OTP jobs are never persisted to the notifications
 * table and are removed from Redis as soon as they complete.
 */
export const notificationService = {
  async sendOtp(phone, code) {
    await getQueue(QUEUE.NOTIFICATIONS).add(
      'otp',
      { channel: 'SMS', to: phone, template: 'OTP_LOGIN', data: { code } },
      {
        removeOnComplete: true,
        removeOnFail: true,
        attempts: 3,
        backoff: { type: 'fixed', delay: 2000 },
      },
    );
  },

  /** Send a non-persisted email (verification / reset links contain secrets). */
  async sendSecretEmail(to, template, data) {
    await getQueue(QUEUE.NOTIFICATIONS).add(
      'secret-email',
      { channel: 'EMAIL', to, template, data },
      {
        removeOnComplete: true,
        removeOnFail: true,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      },
    );
  },

  /**
   * Notify a user on all channels the template supports (or the subset given).
   * Failures are logged, never thrown, so business flows are not interrupted.
   * @param {{ userId: string, template: keyof typeof TEMPLATES, data?: Record<string, unknown>,
   *           channels?: Array<'SMS'|'EMAIL'|'IN_APP'|'WHATSAPP'> }} input
   */
  async notify({ userId, template, data = {}, channels }) {
    try {
      const tpl = TEMPLATES[template];
      if (!tpl) throw new Error(`Unknown template ${template}`);
      const user = await userModel.findById(userId);
      if (!user || user.status === 'DELETED') return;
      const wanted = channels ?? ['SMS', 'EMAIL', 'IN_APP'];

      if (wanted.includes('IN_APP') && tpl.inApp) {
        await notificationModel.create({
          userId,
          channel: 'IN_APP',
          template,
          title: tpl.inApp.title(data),
          body: tpl.inApp.body(data),
          data,
          status: 'SENT',
          sentAt: new Date(),
        });
      }
      const queue = getQueue(QUEUE.NOTIFICATIONS);
      const deliver = async (channel, to) => {
        const row = await notificationModel.create({
          userId,
          channel,
          template,
          data,
          status: 'QUEUED',
        });
        await queue.add('notify', { channel, to, template, data, notificationId: row.id });
      };
      if (wanted.includes('SMS') && tpl.sms && user.phone) await deliver('SMS', user.phone);
      if (wanted.includes('WHATSAPP') && tpl.whatsapp && user.phone)
        await deliver('WHATSAPP', user.phone);
      if (wanted.includes('EMAIL') && tpl.email && user.email && user.emailVerifiedAt)
        await deliver('EMAIL', user.email);
    } catch (err) {
      logger.error({ err, template }, 'notification failed to queue');
    }
  },

  list: (userId, page) => notificationModel.listInApp({ userId, ...page }),
  markRead: (userId, ids) => notificationModel.markRead(userId, ids),
};
