import { supportModel } from '#src/models/support.model.js';
import { db } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';

/** Customer questions go to Sanwaar support only; there is no customer-vendor channel. */
export const supportService = {
  async create(user, { subject, message, orderId, name, contact }) {
    if (orderId) {
      if (!user) throw ApiError.badRequest('Sign in to ask about an order');
      const owns = await db.order.findFirst({
        where: { id: orderId, customerId: user.id },
        select: { id: true },
      });
      if (!owns) throw ApiError.notFound('Order not found');
    }
    if (!user && !contact)
      throw ApiError.validation([{ path: 'contact', message: 'Tell us how to reach you' }]);
    return supportModel.create({
      userId: user?.id ?? null,
      orderId: orderId ?? null,
      subject,
      message,
      name: name ?? null,
      contact: contact ?? null,
    });
  },
  listMine: (userId) => supportModel.listForUser(userId),
  list: (args) => supportModel.list(args),
  async update(id, patch) {
    const t = await supportModel.update(id, patch).catch(() => null);
    if (!t) throw ApiError.notFound('Ticket not found');
    return t;
  },
};
