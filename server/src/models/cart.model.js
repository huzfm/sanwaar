import { db } from './db.js';

const itemInclude = {
  product: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 }, city: true } },
  inventoryItem: true,
};

export const cartModel = {
  getOrCreate: (userId, c = db) =>
    c.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
      include: { items: { include: itemInclude, orderBy: { createdAt: 'asc' } } },
    }),
  addItem: (data, c = db) => c.cartItem.create({ data }),
  findItem: (id, cartId, c = db) => c.cartItem.findFirst({ where: { id, cartId } }),
  updateItem: (id, data, c = db) => c.cartItem.update({ where: { id }, data }),
  removeItem: (id, cartId, c = db) => c.cartItem.deleteMany({ where: { id, cartId } }),
  removeItems: (cartId, ids, c = db) =>
    c.cartItem.deleteMany({ where: { cartId, id: { in: ids } } }),
  countItems: (cartId, c = db) => c.cartItem.count({ where: { cartId } }),
};
