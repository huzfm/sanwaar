import { TEMPLATES } from '#src/config/notificationTemplates.js';
import { notificationModel } from '#src/models/notification.model.js';
import { sms } from '#src/integrations/sms/index.js';
import { email } from '#src/integrations/email/index.js';

/** Deliver one SMS / WhatsApp / email. Throws to let BullMQ retry with backoff. */
export async function processNotification(job) {
  const { channel, to, template, data, notificationId } = job.data;
  const tpl = TEMPLATES[template];
  if (!tpl) throw new Error(`Unknown template ${template}`);
  try {
    if (channel === 'SMS') {
      if (!tpl.sms) return;
      await sms.sendSms({
        to,
        text: tpl.sms.text(data),
        dltTemplateId: tpl.sms.dltTemplateId,
        vars: data,
      });
    } else if (channel === 'WHATSAPP') {
      const text = tpl.sms?.text(data) ?? tpl.inApp?.body(data);
      await sms.sendWhatsApp({
        to,
        text,
        templateName: tpl.whatsapp?.templateName,
        params: tpl.whatsapp?.params(data),
      });
    } else if (channel === 'EMAIL') {
      if (!tpl.email) return;
      await email.send({ to, subject: tpl.email.subject(data), text: tpl.email.text(data) });
    }
    if (notificationId)
      await notificationModel.update(notificationId, { status: 'SENT', sentAt: new Date() });
  } catch (err) {
    const final = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    if (notificationId && final)
      await notificationModel.update(notificationId, {
        status: 'FAILED',
        error: String(err.message).slice(0, 500),
      });
    throw err;
  }
}
