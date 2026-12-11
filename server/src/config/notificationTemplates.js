/**
 * Notification templates. SMS in India must use DLT-registered templates: put the approved
 * template id in `dltTemplateId` and keep `sms` text identical to the registered content
 * (variables in the same order). Customer-facing copy never mentions vendors.
 * @typedef {{ sms?: { dltTemplateId: string, text: (d: any) => string },
 *             whatsapp?: { templateName: string, params: (d: any) => string[] },
 *             email?: { subject: (d: any) => string, text: (d: any) => string },
 *             inApp?: { title: (d: any) => string, body: (d: any) => string } }} Template
 * @type {Record<string, Template>}
 */
export const TEMPLATES = {
  OTP_LOGIN: {
    sms: {
      dltTemplateId: 'DLT_TBD_OTP_LOGIN',
      text: (d) =>
        `${d.code} is your Sanwaar verification code. It expires in 5 minutes. Do not share it with anyone.`,
    },
  },
  EMAIL_VERIFY: {
    email: {
      subject: () => 'Verify your email for Sanwaar',
      text: (d) =>
        `Hi ${d.name ?? 'there'},\n\nVerify your email by opening this link (valid for 24 hours):\n${d.link}\n\nIf you did not sign up, ignore this email.\n\n— Team Sanwaar`,
    },
  },
  PASSWORD_RESET: {
    email: {
      subject: () => 'Reset your Sanwaar password',
      text: (d) =>
        `Hi ${d.name ?? 'there'},\n\nReset your password using this link (valid for 30 minutes, single use):\n${d.link}\n\nIf you did not request this, you can ignore this email; your password stays the same.\n\n— Team Sanwaar`,
    },
  },
  STAFF_WELCOME: {
    email: {
      subject: () => 'Your Sanwaar staff account',
      text: (d) =>
        `Hi ${d.name},\n\nA ${d.role} account has been created for you at ${d.link}.\nSign in with this email and the temporary password shared with you by your administrator. You will be asked to change it${d.totp ? ' and set up two-factor authentication' : ''} on first sign-in.\n\n— Team Sanwaar`,
    },
  },
  ORDER_PLACED: {
    sms: {
      dltTemplateId: 'DLT_TBD_ORDER_PLACED',
      text: (d) => `Your Sanwaar order ${d.orderNumber} is confirmed. Track it at ${d.link}`,
    },
    email: {
      subject: (d) => `Order ${d.orderNumber} confirmed`,
      text: (d) =>
        `Thank you! Your order ${d.orderNumber} for ${d.total} is confirmed.\nTrack it: ${d.link}\n\n— Team Sanwaar`,
    },
    inApp: { title: () => 'Order confirmed', body: (d) => `Order ${d.orderNumber} is confirmed.` },
  },
  ORDER_STATUS: {
    inApp: { title: (d) => d.label, body: (d) => `${d.itemTitle}: ${d.label}` },
  },
  OUT_FOR_DELIVERY: {
    sms: {
      dltTemplateId: 'DLT_TBD_OUT_FOR_DELIVERY',
      text: (d) =>
        `Your Sanwaar order ${d.orderNumber} is out for delivery. Share OTP ${d.otp} with our executive only on receiving it.${d.cod ? ` Amount to pay: ${d.cod}.` : ''}`,
    },
    inApp: {
      title: () => 'Out for delivery',
      body: (d) => `Order ${d.orderNumber} is on its way. Delivery OTP: ${d.otp}`,
    },
  },
  DELIVERED: {
    sms: {
      dltTemplateId: 'DLT_TBD_DELIVERED',
      text: (d) =>
        `Your Sanwaar order ${d.orderNumber} has been delivered. Enjoy your special day!`,
    },
    inApp: { title: () => 'Delivered', body: (d) => `Order ${d.orderNumber} was delivered.` },
  },
  RETURN_SCHEDULED: {
    sms: {
      dltTemplateId: 'DLT_TBD_RETURN_SCHEDULED',
      text: (d) =>
        `Return pickup for Sanwaar order ${d.orderNumber} is scheduled on ${d.date}. Please keep the outfit ready.`,
    },
    inApp: {
      title: () => 'Return pickup scheduled',
      body: (d) => `We'll pick up your rental on ${d.date}.`,
    },
  },
  DEPOSIT_SETTLED: {
    sms: {
      dltTemplateId: 'DLT_TBD_DEPOSIT',
      text: (d) =>
        `Your Sanwaar security deposit for order ${d.orderNumber} is settled. Refund: ${d.refund}.`,
    },
    inApp: {
      title: () => 'Deposit settled',
      body: (d) =>
        `Refund of ${d.refund} for order ${d.orderNumber}.${d.reason ? ` Deduction: ${d.reason}` : ''}`,
    },
  },
  BOOKING_CONFIRMED: {
    sms: {
      dltTemplateId: 'DLT_TBD_BOOKING',
      text: (d) =>
        `Your Sanwaar booking ${d.bookingNumber} with ${d.artist} on ${d.when} is confirmed.`,
    },
    inApp: {
      title: () => 'Booking confirmed',
      body: (d) => `${d.service} with ${d.artist} on ${d.when}.`,
    },
  },
  BOOKING_CANCELLED: {
    sms: {
      dltTemplateId: 'DLT_TBD_BOOKING_CANCEL',
      text: (d) => `Your Sanwaar booking ${d.bookingNumber} is cancelled. Refund: ${d.refund}.`,
    },
    inApp: {
      title: () => 'Booking cancelled',
      body: (d) => `Booking ${d.bookingNumber} cancelled. Refund: ${d.refund}.`,
    },
  },
  ARTIST_NEW_BOOKING: {
    inApp: {
      title: () => 'New booking',
      body: (d) => `${d.service} on ${d.when} (${d.bookingNumber}).`,
    },
  },
  VENDOR_STATUS: {
    email: {
      subject: (d) => `Your Sanwaar seller account is ${d.status.toLowerCase()}`,
      text: (d) =>
        `Hello,\n\nYour seller account status is now ${d.status}.${d.reason ? `\nReason: ${d.reason}` : ''}\n\n— Team Sanwaar`,
    },
    inApp: {
      title: (d) => `Account ${d.status.toLowerCase()}`,
      body: (d) => d.reason ?? 'Your seller account status changed.',
    },
  },
  PRODUCT_REVIEWED: {
    inApp: {
      title: (d) => `Listing ${d.status.toLowerCase()}`,
      body: (d) => `${d.title}${d.reason ? `: ${d.reason}` : ''}`,
    },
  },
  VENDOR_NEW_ORDER: {
    inApp: {
      title: () => 'New order',
      body: (d) => `${d.itemTitle} (${d.size}) for ${d.city}. Pickup will be scheduled by Sanwaar.`,
    },
  },
  TASK_ASSIGNED: {
    inApp: { title: () => 'New task', body: (d) => `${d.type} scheduled ${d.when}` },
  },
  PAYOUT_PAID: {
    inApp: { title: () => 'Payout sent', body: (d) => `${d.amount} paid (ref ${d.reference}).` },
  },
};
