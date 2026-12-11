import nodemailer from 'nodemailer';
import { env } from '#src/config/env.js';
import { logger } from '#src/utils/logger.js';

/**
 * Transactional email provider.
 * @typedef {{ send(input: { to: string, subject: string, text: string }): Promise<void> }} EmailProvider
 */

/** @type {EmailProvider} */
export const email =
  env.EMAIL_PROVIDER === 'smtp'
    ? (() => {
        const transport = nodemailer.createTransport(env.SMTP_URL);
        return {
          async send({ to, subject, text }) {
            await transport.sendMail({ from: env.EMAIL_FROM, to, subject, text });
          },
        };
      })()
    : {
        async send({ subject, text }) {
          // Development only: print so verification/reset links can be followed locally.
          logger.warn(`[dev email] ${subject}\n${text}`);
        },
      };
