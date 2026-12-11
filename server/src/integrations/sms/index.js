import { env } from '#src/config/env.js';
import { logger } from '#src/utils/logger.js';
import { maskPhone } from '#src/utils/phone.js';
import { httpJson } from '#src/utils/http.js';

/**
 * Pluggable SMS/WhatsApp provider.
 * @typedef {{ sendSms(input: { to: string, text: string, dltTemplateId: string, vars?: Record<string, unknown> }): Promise<void>,
 *             sendWhatsApp(input: { to: string, text: string, templateName?: string, params?: string[] }): Promise<void> }} SmsProvider
 */

/** @returns {SmsProvider} */
function consoleProvider() {
  return {
    async sendSms({ to, text }) {
      // Development only. Prints the message so OTPs can be used locally.
      logger.warn({ to: maskPhone(to) }, `[dev sms] ${text}`);
    },
    async sendWhatsApp({ to, text }) {
      logger.warn({ to: maskPhone(to) }, `[dev whatsapp] ${text}`);
    },
  };
}

/** MSG91 Flow API: the DLT template must be configured as a Flow whose variables match `vars`. */
function msg91Provider() {
  return {
    async sendSms({ to, dltTemplateId, vars }) {
      await httpJson('https://control.msg91.com/api/v5/flow', {
        method: 'POST',
        headers: { authkey: env.MSG91_AUTH_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          template_id: dltTemplateId,
          sender: env.MSG91_SENDER_ID,
          short_url: '0',
          recipients: [{ mobiles: to.replace('+', ''), ...vars }],
        }),
      });
    },
    async sendWhatsApp() {
      throw new Error('WhatsApp via MSG91 is not configured');
    },
  };
}

function twilioProvider() {
  const send = (form) =>
    httpJson(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(form).toString(),
    });
  return {
    async sendSms({ to, text }) {
      await send({ To: to, From: env.TWILIO_FROM, Body: text });
    },
    async sendWhatsApp({ to, text }) {
      if (!env.TWILIO_WHATSAPP_FROM) throw new Error('TWILIO_WHATSAPP_FROM not set');
      await send({
        To: `whatsapp:${to}`,
        From: `whatsapp:${env.TWILIO_WHATSAPP_FROM}`,
        Body: text,
      });
    },
  };
}

/** @type {SmsProvider} */
export const sms =
  env.SMS_PROVIDER === 'msg91'
    ? msg91Provider()
    : env.SMS_PROVIDER === 'twilio'
      ? twilioProvider()
      : consoleProvider();
