import { addressModel } from '#src/models/address.model.js';
import { transaction } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';

const MAX_ADDRESSES = 20;

export const addressService = {
  list: (userId) => addressModel.listForUser(userId),

  async get(userId, id) {
    const a = await addressModel.findForUser(id, userId);
    if (!a) throw ApiError.notFound('Address not found');
    return a;
  },

  async create(userId, input) {
    if ((await addressModel.countForUser(userId)) >= MAX_ADDRESSES)
      throw ApiError.badRequest('Address limit reached');
    return transaction(async (tx) => {
      const isFirst = (await addressModel.countForUser(userId, tx)) === 0;
      const makeDefault = input.isDefault || isFirst;
      if (makeDefault) await addressModel.clearDefault(userId, tx);
      return addressModel.create({ ...input, userId, isDefault: makeDefault }, tx);
    });
  },

  async update(userId, id, patch) {
    await this.get(userId, id);
    return transaction(async (tx) => {
      if (patch.isDefault) await addressModel.clearDefault(userId, tx);
      return addressModel.update(id, patch, tx);
    });
  },

  /** Soft delete so past orders keep their reference. Orders store their own snapshot anyway. */
  async remove(userId, id) {
    await this.get(userId, id);
    await addressModel.update(id, { deletedAt: new Date(), isDefault: false });
  },
};
