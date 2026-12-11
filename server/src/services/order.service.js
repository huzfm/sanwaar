import { ACCOUNT, TXN2 } from '#src/config/ledger.js';
import { canTransition } from '#src/config/orderFlow.js';
import { orderModel, orderItemModel } from '#src/models/order.model.js';
import { productModel } from '#src/models/product.model.js';
import { inventoryModel, rentalBlockModel } from '#src/models/inventory.model.js';
import { cartModel } from '#src/models/cart.model.js';
import { depositModel } from '#src/models/deposit.model.js';
import { userModel } from '#src/models/user.model.js';
import { sequenceModel } from '#src/models/sequence.model.js';
import { deliveryTaskModel } from '#src/models/delivery.model.js';
import { transaction } from '#src/models/db.js';
import { redis } from '#src/integrations/redis.js';
import { gateway } from '#src/integrations/payments/index.js';
import { getQueue, QUEUE } from '#src/jobs/queues.js';
import { ApiError } from '#src/utils/ApiError.js';
import { addDays, toIstYmd } from '#src/utils/dates.js';
import { formatPaise } from '#src/utils/money.js';
import { logger } from '#src/utils/logger.js';
import { env } from '#src/config/env.js';
import { addressService } from './address.service.js';
import { cityService } from './city.service.js';
import { settingsService } from './settings.service.js';
import { pricing } from './pricing.service.js';
import { availabilityService } from './availability.service.js';
import { cartService } from './cart.service.js';
import { ledgerService } from './ledger.service.js';
import { notificationService } from './notification.service.js';
import { auditService, AUDIT } from './audit.service.js';
import { riskService } from './risk.service.js';

const yymmdd = () => toIstYmd(new Date()).slice(2).replace(/-/g, '');

/**
 * Change an order item's status after checking the state machine for the actor.
 * @param {any} tx @param {{ id: string, status: string }} item
 * @param {string} to @param {'SYSTEM'|'OPS'|'EXEC'|'CUSTOMER'} actor
 */
export async function transitionItem(
  tx,
  item,
  to,
  actor,
  { actorId = null, note = null, data = {} } = {},
) {
  if (!canTransition(item.status, to, actor)) {
    throw ApiError.conflict(`Cannot move item from ${item.status} to ${to}`);
  }
  const res = await orderItemModel.transition(item.id, item.status, { status: to, ...data }, tx);
  if (res.count === 0)
    throw ApiError.conflict('The item was updated by someone else. Refresh and try again.');
  await orderItemModel.addEvent(
    { orderItemId: item.id, fromStatus: item.status, toStatus: to, actorId, note },
    tx,
  );
  item.status = to;
  return item;
}

/** Recompute the order-level status from its items. */
export async function syncOrderStatus(tx, orderId) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: { items: { select: { status: true } } },
  });
  if (!order || ['PENDING_PAYMENT', 'CANCELLED'].includes(order.status)) return order;
  const st = order.items.map((i) => i.status);
  const done = (s) => ['COMPLETED', 'REFUNDED', 'CANCELLED'].includes(s);
  let next = 'IN_PROGRESS';
  if (st.every((s) => s === 'CANCELLED')) next = 'CANCELLED';
  else if (st.every(done)) next = 'COMPLETED';
  else if (st.some((s) => s === 'DISPUTED')) next = 'DISPUTED';
  else if (st.every((s) => s === 'CONFIRMED' || s === 'CANCELLED')) next = 'CONFIRMED';
  if (next !== order.status)
    await tx.order.update({ where: { id: orderId }, data: { status: next } });
  return { ...order, status: next };
}

/** Ledger lines that recognise an order's revenue split (and their exact reversal). */
function recognitionLines(order, items) {
  const lines = [
    { account: ACCOUNT.CUSTOMER_RECEIVABLE, ref: order.customerId, dr: order.totalPaise },
  ];
  for (const i of items) {
    lines.push({
      account: ACCOUNT.VENDOR_PAYABLE,
      ref: i.vendorId,
      cr: i.vendorPayablePaise,
      orderItemId: i.id,
    });
    lines.push({ account: ACCOUNT.COMMISSION_REVENUE, cr: i.commissionPaise, orderItemId: i.id });
    lines.push({ account: ACCOUNT.TAX_PAYABLE, cr: i.taxPaise, orderItemId: i.id });
    lines.push({ account: ACCOUNT.DEPOSIT_LIABILITY, cr: i.depositPaise, orderItemId: i.id });
  }
  lines.push({ account: ACCOUNT.DELIVERY_FEE_REVENUE, cr: order.deliveryFeePaise });
  return lines;
}
const reverse = (lines) => lines.map((l) => ({ ...l, dr: l.cr, cr: l.dr }));

export const orderService = {
  transitionItem,
  syncOrderStatus,

  // ─────────────────────────── Checkout ───────────────────────────

  /**
   * Create an order from the bag. All amounts are computed here from current DB prices.
   * BUY units are reserved (Redis lock + DB status) and RENT units get HELD blocks, both for
   * `checkout.holdMinutes`; unpaid orders are released by the hold-expiry job.
   */
  async checkout(user, { addressId, paymentMethod, cartItemIds, notes }, idempotencyKey, ctx) {
    const existing = await orderModel.findByIdempotency(user.id, idempotencyKey);
    if (existing) return { order: existing, payment: await this.paymentIntent(existing) };

    const [address, settings] = await Promise.all([
      addressService.get(user.id, addressId),
      Promise.all(
        ['checkout', 'tax', 'cod', 'commission', 'returns'].map((k) => settingsService.get(k)),
      ).then(([checkout, tax, cod, commission, returns]) => ({
        checkout,
        tax,
        cod,
        commission,
        returns,
      })),
    ]);
    const area = await cityService.checkPincode(address.pincode);
    if (!area.serviceable)
      throw new ApiError(422, 'NOT_SERVICEABLE', 'We do not deliver to this pincode yet');

    const cart = await cartModel.getOrCreate(user.id);
    const selected = cartItemIds?.length
      ? cart.items.filter((i) => cartItemIds.includes(i.id))
      : cart.items;
    if (!selected.length) throw ApiError.badRequest('Your bag is empty');
    if (selected.length > settings.checkout.maxItemsPerOrder)
      throw ApiError.badRequest('Too many items in one order');

    // Price every line from the database.
    const lines = [];
    const taken = []; // units already assigned in this checkout (two lines must never share a unit)
    for (const ci of selected) {
      const product = await productModel.findForCheckout(ci.productId);
      if (!product || product.status !== 'APPROVED' || product.vendor.status !== 'APPROVED') {
        throw ApiError.conflict(
          `"${ci.product.title}" is no longer available. Remove it from your bag to continue.`,
        );
      }
      if (product.cityId !== area.city.id) {
        throw new ApiError(
          422,
          'CITY_MISMATCH',
          `"${product.title}" can only be delivered in ${ci.product.city?.name ?? 'its city'}`,
        );
      }
      const line = pricing.line({
        product,
        mode: ci.mode,
        rentDays: ci.rentDays,
        vendorCommissionBps: product.vendor.commissionBps ?? settings.commission.vendorDefaultBps,
        taxSettings: settings.tax,
        inclusive: settings.checkout.pricesIncludeTax,
      });
      let unitId;
      if (ci.mode === 'RENT') {
        await availabilityService.validateRequest(product, toIstYmd(ci.rentStart), ci.rentDays);
        const free = await availabilityService.pickUnit(
          product,
          ci.inventoryItem.size,
          toIstYmd(ci.rentStart),
          ci.rentDays,
          taken,
        );
        if (!free)
          throw ApiError.conflict(`"${product.title}" is no longer available for your dates`);
        unitId = free.id;
      } else {
        const unit =
          ci.inventoryItem.status === 'AVAILABLE' && !taken.includes(ci.inventoryItem.id)
            ? ci.inventoryItem
            : await cartService.pickBuyUnit(product.id, ci.inventoryItem.size, taken);
        if (!unit) throw ApiError.conflict(`"${product.title}" has just been sold out`);
        unitId = unit.id;
      }
      taken.push(unitId);
      lines.push({ ci, product, line, unitId });
    }

    const itemsSubtotal = lines.reduce((s, l) => s + l.line.unitPricePaise, 0);
    const deposit = lines.reduce((s, l) => s + l.line.depositPaise, 0);
    const tax = lines.reduce((s, l) => s + l.line.taxPaise, 0);
    const deliveryFee = area.deliveryFeePaise || settings.checkout.defaultDeliveryFeePaise;
    const total = itemsSubtotal + deposit + deliveryFee;

    let onlinePayable = total;
    let codPayable = 0;
    if (paymentMethod === 'COD') {
      await this.assertCodAllowed(user.id, total, deposit, settings.cod);
      ({ onlinePayablePaise: onlinePayable, codPayablePaise: codPayable } = pricing.codSplit({
        totalPaise: total,
        depositPaise: deposit,
        codSettings: settings.cod,
      }));
    }
    const depositMethod =
      paymentMethod === 'ONLINE' || !settings.cod.allowCashDeposit ? 'ONLINE' : 'COD';
    const holdMs = settings.checkout.holdMinutes * 60_000;
    const heldUntil = new Date(Date.now() + holdMs);

    // Redis locks for purchase units (fast fail across instances); DB status is the source of truth.
    const lockKeys = lines.filter((l) => l.ci.mode === 'BUY').map((l) => `hold:unit:${l.unitId}`);
    const lockToken = `${user.id}:${idempotencyKey}`;
    for (const key of lockKeys) {
      const ok = await redis.set(key, lockToken, 'PX', holdMs, 'NX');
      if (!ok) {
        await this.releaseLocks(lockKeys, lockToken);
        throw ApiError.conflict(
          'Someone else is checking out one of these items right now. Please try again shortly.',
        );
      }
    }

    let order;
    try {
      order = await transaction(async (tx) => {
        const seq = await sequenceModel.next(`order:${yymmdd()}`, tx);
        const created = await orderModel.create(
          {
            orderNumber: `SW${yymmdd()}${String(seq).padStart(4, '0')}`,
            customerId: user.id,
            cityId: area.city.id,
            status: 'PENDING_PAYMENT',
            paymentMethod,
            itemsSubtotalPaise: itemsSubtotal,
            depositPaise: deposit,
            deliveryFeePaise: deliveryFee,
            taxPaise: tax,
            totalPaise: total,
            onlinePayablePaise: onlinePayable,
            codPayablePaise: codPayable,
            shippingAddress: {
              name: address.name,
              phone: address.phone,
              line1: address.line1,
              line2: address.line2,
              landmark: address.landmark,
              city: address.city,
              state: address.state,
              pincode: address.pincode,
            },
            pincode: address.pincode,
            idempotencyKey,
            holdExpiresAt: heldUntil,
            notes: notes ?? null,
          },
          tx,
        );
        for (const { ci, product, line, unitId } of lines) {
          const item = await tx.orderItem.create({
            data: {
              orderId: created.id,
              productId: product.id,
              inventoryItemId: unitId,
              vendorId: product.vendor.id,
              mode: ci.mode,
              status: 'PENDING_PAYMENT',
              titleSnapshot: product.title,
              size: ci.inventoryItem.size,
              imageUrl: product.images[0]?.url ?? null,
              unitPricePaise: line.unitPricePaise,
              depositPaise: line.depositPaise,
              rentStart: ci.mode === 'RENT' ? ci.rentStart : null,
              rentEnd: ci.mode === 'RENT' ? addDays(ci.rentStart, ci.rentDays) : null,
              rentDays: ci.mode === 'RENT' ? ci.rentDays : null,
              hsnCode: line.hsnCode,
              taxRateBps: line.taxRateBps,
              taxableValuePaise: line.taxableValuePaise,
              taxPaise: line.taxPaise,
              commissionBps: line.commissionBps,
              commissionPaise: line.commissionPaise,
              vendorPayablePaise: line.vendorPayablePaise,
            },
          });
          await orderItemModel.addEvent(
            { orderItemId: item.id, toStatus: 'PENDING_PAYMENT', actorId: user.id },
            tx,
          );
          if (ci.mode === 'BUY') {
            const r = await inventoryModel.reserve(unitId, created.id, heldUntil, tx);
            if (r.count === 0) throw ApiError.conflict(`"${product.title}" has just been sold out`);
          } else {
            await availabilityService.hold(tx, {
              product,
              inventoryItemId: unitId,
              startYmd: toIstYmd(ci.rentStart),
              days: ci.rentDays,
              orderItemId: item.id,
              heldUntil,
            });
            await depositModel.create(
              {
                orderId: created.id,
                orderItemId: item.id,
                amountPaise: line.depositPaise,
                collectionMethod: depositMethod,
                status: 'PENDING',
              },
              tx,
            );
          }
        }
        await cartService.clearItems(
          cart.id,
          selected.map((s) => s.id),
          tx,
        );
        return created;
      });
    } catch (err) {
      await this.releaseLocks(lockKeys, lockToken);
      throw err;
    }

    await auditService.record({
      ...ctx,
      action: 'order.created',
      entityType: 'order',
      entityId: order.id,
      metadata: { total, paymentMethod },
    });

    if (onlinePayable > 0) {
      await getQueue(QUEUE.HOLD_EXPIRY).add(
        'order',
        { orderId: order.id },
        { delay: holdMs + 5_000, jobId: `order-${order.id}` },
      );
      const { paymentService } = await import('./payment.service.js');
      await paymentService
        .createForOrder(order, onlinePayable, paymentMethod === 'COD' ? 'COD_ADVANCE' : 'ORDER')
        .catch((err) => logger.error({ err, orderId: order.id }, 'gateway order creation failed'));
    } else {
      await this.confirm(order.id, 'SYSTEM');
    }
    const fresh = await orderModel.findForCustomer(order.id, user.id);
    return { order: fresh, payment: await this.paymentIntent(fresh) };
  },

  async releaseLocks(keys, token) {
    for (const k of keys) if ((await redis.get(k)) === token) await redis.del(k);
  },

  /** COD rules: enabled, not blocked, value limits (stricter for new customers). */
  async assertCodAllowed(userId, totalPaise, depositPaise, cod) {
    if (!cod.enabled)
      throw new ApiError(422, 'COD_UNAVAILABLE', 'Cash on delivery is not available right now');
    const user = await userModel.findById(userId);
    if (user.codBlocked)
      throw new ApiError(
        422,
        'COD_UNAVAILABLE',
        'Cash on delivery is not available for your account. Please pay online.',
      );
    const cashDue = totalPaise - (cod.allowCashDeposit ? 0 : depositPaise);
    if (cashDue > cod.maxOrderValuePaise) {
      throw new ApiError(
        422,
        'COD_LIMIT',
        `Cash on delivery is available for orders up to ${formatPaise(cod.maxOrderValuePaise)}`,
      );
    }
    const completed = await userModel.countCompletedOrders(userId);
    if (completed < cod.newCustomerCompletedOrders && cashDue > cod.newCustomerMaxOrderValuePaise) {
      throw new ApiError(
        422,
        'COD_LIMIT',
        `For your first order, cash on delivery is available up to ${formatPaise(cod.newCustomerMaxOrderValuePaise)}`,
      );
    }
  },

  /** Current payment intent for an unpaid order (to resume checkout after a reload). */
  async paymentIntent(order) {
    if (!order || order.status !== 'PENDING_PAYMENT') return null;
    const p = (order.payments ?? []).find((x) => x.status === 'CREATED');
    return p
      ? {
          provider: p.provider,
          keyId: gateway.keyId,
          providerOrderId: p.providerOrderId,
          amountPaise: p.amountPaise,
        }
      : null;
  },

  async retryPayment(userId, orderId) {
    const order = await orderModel.findForCustomer(orderId, userId);
    if (!order) throw ApiError.notFound('Order not found');
    if (order.status !== 'PENDING_PAYMENT')
      throw ApiError.conflict('This order does not need payment');
    if (order.holdExpiresAt && order.holdExpiresAt < new Date())
      throw ApiError.conflict('This checkout has expired. Please place the order again.');
    let intent = await this.paymentIntent(order);
    if (!intent) {
      const { paymentService } = await import('./payment.service.js');
      await paymentService.createForOrder(
        order,
        order.onlinePayablePaise - order.paidPaise,
        order.paymentMethod === 'COD' ? 'COD_ADVANCE' : 'ORDER',
      );
      intent = await this.paymentIntent(await orderModel.findForCustomer(orderId, userId));
    }
    return intent;
  },

  // ─────────────────────────── Lifecycle ───────────────────────────

  /**
   * Confirm a paid (or pure COD) order: activate holds, mark purchase units sold, recognise the
   * revenue split in the ledger and create vendor pickup tasks. Idempotent.
   */
  async confirm(orderId, actor = 'SYSTEM', externalTx = null) {
    const run = async (tx) => {
      await orderModel.lockById(orderId, tx);
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true, customer: true },
      });
      if (!order || order.status !== 'PENDING_PAYMENT') return null;
      await tx.order.update({
        where: { id: orderId },
        data: { status: 'CONFIRMED', placedAt: new Date(), holdExpiresAt: null },
      });
      for (const item of order.items) {
        await transitionItem(tx, item, 'CONFIRMED', actor);
        if (item.mode === 'BUY') await inventoryModel.markSold(item.inventoryItemId, orderId, tx);
      }
      await rentalBlockModel.activateForOrderItems(
        order.items.filter((i) => i.mode === 'RENT').map((i) => i.id),
        tx,
      );
      await tx.deposit.updateMany({
        where: { orderId, collectionMethod: 'ONLINE', status: 'PENDING' },
        data: { status: 'HELD', heldAt: new Date() },
      });
      await ledgerService.post(tx, {
        txnType: TXN2.ORDER_RECOGNIZED,
        orderId,
        lines: recognitionLines(order, order.items),
      });
      const { deliveryService } = await import('./delivery.service.js');
      await deliveryService.createPickupTasks(tx, order);
      return order;
    };
    const order = externalTx ? await run(externalTx) : await transaction(run);
    if (!order) return false;
    const after = async () => {
      await this.releaseLocks(
        order.items.filter((i) => i.mode === 'BUY').map((i) => `hold:unit:${i.inventoryItemId}`),
        `${order.customerId}:${order.idempotencyKey}`,
      );
      await notificationService.notify({
        userId: order.customerId,
        template: 'ORDER_PLACED',
        data: {
          orderNumber: order.orderNumber,
          total: formatPaise(order.totalPaise),
          link: `${env.WEB_ORIGIN}/orders/${order.id}`,
        },
      });
      const vendors = new Map();
      for (const i of order.items) if (!vendors.has(i.vendorId)) vendors.set(i.vendorId, i);
      for (const [vendorId, i] of vendors) {
        const v = await (
          await import('#src/models/vendor.model.js')
        ).vendorModel.findById(vendorId);
        if (v)
          await notificationService.notify({
            userId: v.userId,
            template: 'VENDOR_NEW_ORDER',
            data: { itemTitle: i.titleSnapshot, size: i.size, city: order.shippingAddress?.city },
            channels: ['IN_APP'],
          });
      }
      if (order.paymentMethod === 'ONLINE') {
        await getQueue(QUEUE.PAYOUTS).add(
          'create-transfers',
          { orderId },
          { jobId: `transfers-${orderId}` },
        );
      }
    };
    const safeAfter = () =>
      after().catch((err) => logger.error({ err, orderId }, 'post-confirm hooks failed'));
    // Inside an outer transaction the caller runs the hooks after it commits.
    if (externalTx) return safeAfter;
    await safeAfter();
    return true;
  },

  /** Payment captured for an order (called by the payment service inside its transaction). */
  async onPaymentCaptured(tx, payment) {
    await orderModel.lockById(payment.orderId, tx);
    const order = await tx.order.findUnique({ where: { id: payment.orderId } });
    const paid = order.paidPaise + payment.amountPaise;
    await tx.order.update({
      where: { id: order.id },
      data: {
        paidPaise: paid,
        paymentStatus: paid >= order.totalPaise ? 'PAID' : 'PARTIALLY_PAID',
      },
    });
    if (order.status === 'CANCELLED') return { refundNeeded: true, order };
    if (order.status === 'PENDING_PAYMENT' && paid >= order.onlinePayablePaise) {
      const afterCommit = await this.confirm(order.id, 'SYSTEM', tx);
      return {
        confirmed: true,
        order,
        afterCommit: typeof afterCommit === 'function' ? afterCommit : null,
      };
    }
    return { order };
  },

  /**
   * Cancel an order before any item has left the vendor. Releases stock and dates, reverses the
   * ledger recognition, cancels tasks and refunds everything paid online.
   * @param {'CUSTOMER'|'OPS'|'SYSTEM'} actor
   */
  async cancel(orderId, { actor, actorId = null, reason, customerId = null }, ctx = {}) {
    const result = await transaction(async (tx) => {
      await orderModel.lockById(orderId, tx);
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!order || (customerId && order.customerId !== customerId))
        throw ApiError.notFound('Order not found');
      if (order.status === 'CANCELLED') return { order, already: true };
      const live = order.items.filter((i) => i.status !== 'CANCELLED');
      if (!live.every((i) => ['PENDING_PAYMENT', 'CONFIRMED'].includes(i.status))) {
        throw ApiError.conflict(
          'This order can no longer be cancelled because it is already on its way. Please contact support.',
        );
      }
      const wasConfirmed = order.status !== 'PENDING_PAYMENT';
      for (const item of live) {
        await transitionItem(
          tx,
          item,
          'CANCELLED',
          actor === 'CUSTOMER' ? 'CUSTOMER' : actor === 'OPS' ? 'OPS' : 'SYSTEM',
          { actorId, note: reason },
        );
        if (item.mode === 'BUY') {
          await tx.inventoryItem.updateMany({
            where: { id: item.inventoryItemId, reservedOrderId: orderId },
            data: { status: 'AVAILABLE', reservedOrderId: null, reservedUntil: null },
          });
        }
      }
      await rentalBlockModel.releaseForOrderItems(
        live.map((i) => i.id),
        tx,
      );
      await tx.deposit.updateMany({
        where: { orderId, status: { in: ['PENDING', 'HELD'] } },
        data: { status: 'REFUNDED', settledAt: new Date(), deductionReason: 'Order cancelled' },
      });
      await deliveryTaskModel.cancelOpenForOrder(orderId, tx);
      if (wasConfirmed) {
        await ledgerService.post(tx, {
          txnType: TXN2.ORDER_REVERSAL,
          orderId,
          memo: 'order cancelled',
          lines: reverse(recognitionLines(order, live)),
        });
      }
      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: reason ?? null,
          holdExpiresAt: null,
        },
      });
      await auditService.record(
        {
          ...ctx,
          action: AUDIT.ORDER_CANCELLED,
          entityType: 'order',
          entityId: orderId,
          metadata: { actor, reason },
        },
        tx,
      );
      return { order: updated, items: live };
    });
    if (result.already) return result.order;

    await this.releaseLocks(
      result.items.filter((i) => i.mode === 'BUY').map((i) => `hold:unit:${i.inventoryItemId}`),
      `${result.order.customerId}:${result.order.idempotencyKey}`,
    );
    const { paymentService } = await import('./payment.service.js');
    await paymentService.refundAllForOrder(orderId, reason ?? 'Order cancelled', actorId);
    if (actor === 'CUSTOMER') await riskService.checkCancellations(result.order.customerId);
    return orderModel.findById(orderId);
  },

  /** Release an unpaid checkout whose hold expired (job). */
  async expireHold(orderId) {
    const order = await orderModel.findById(orderId);
    if (!order || order.status !== 'PENDING_PAYMENT') return false;
    if (order.holdExpiresAt && order.holdExpiresAt > new Date()) return false;
    await this.cancel(orderId, { actor: 'SYSTEM', reason: 'Payment not completed in time' });
    return true;
  },

  /**
   * Refund a single item (QC failure or approved return). Reverses its ledger lines; refunds
   * online money via the gateway, or reduces the cash still due on a COD order.
   */
  async refundItem(tx, item, { reason, actorId, includeDeposit = true }) {
    const order = await tx.order.findUnique({ where: { id: item.orderId } });
    const lines = [
      {
        account: ACCOUNT.CUSTOMER_RECEIVABLE,
        ref: order.customerId,
        cr: item.unitPricePaise + (includeDeposit ? item.depositPaise : 0),
      },
      {
        account: ACCOUNT.VENDOR_PAYABLE,
        ref: item.vendorId,
        dr: item.vendorPayablePaise,
        orderItemId: item.id,
      },
      { account: ACCOUNT.COMMISSION_REVENUE, dr: item.commissionPaise, orderItemId: item.id },
      { account: ACCOUNT.TAX_PAYABLE, dr: item.taxPaise, orderItemId: item.id },
      {
        account: ACCOUNT.DEPOSIT_LIABILITY,
        dr: includeDeposit ? item.depositPaise : 0,
        orderItemId: item.id,
      },
    ];
    await ledgerService.post(tx, {
      txnType: TXN2.ORDER_REVERSAL,
      orderId: order.id,
      memo: reason,
      createdById: actorId,
      lines,
    });
    if (includeDeposit && item.depositPaise) {
      await tx.deposit.updateMany({
        where: { orderItemId: item.id, status: { in: ['PENDING', 'HELD'] } },
        data: { status: 'REFUNDED', settledAt: new Date(), deductionReason: reason },
      });
    }
    const amount = item.unitPricePaise + (includeDeposit ? item.depositPaise : 0);
    // Cash not yet collected: just lower what the executive collects.
    const cashOutstanding =
      order.paymentMethod === 'COD'
        ? Math.max(0, order.totalPaise - order.paidPaise - order.refundedPaise)
        : 0;
    const fromCash = Math.min(cashOutstanding, amount);
    if (fromCash > 0) {
      await tx.order.update({
        where: { id: order.id },
        data: { codPayablePaise: { decrement: fromCash }, totalPaise: { decrement: fromCash } },
      });
      await tx.deliveryTask.updateMany({
        where: {
          orderId: order.id,
          type: 'DELIVER_TO_CUSTOMER',
          status: { in: ['UNASSIGNED', 'ASSIGNED', 'IN_PROGRESS'] },
        },
        data: { codAmountPaise: { decrement: fromCash } },
      });
      // The CUSTOMER_RECEIVABLE credit above already cancels the cash we will no longer collect.
    }
    return { refundOnlinePaise: amount - fromCash, orderId: order.id };
  },

  // ─────────────────────────── Customer queries ───────────────────────────

  listForCustomer: (customerId, page) => orderModel.listForCustomer({ customerId, ...page }),

  async getForCustomer(customerId, id) {
    const o = await orderModel.findForCustomer(id, customerId);
    if (!o) throw ApiError.notFound('Order not found');
    return o;
  },

  /** Customer asks to return a purchased item within the return window. */
  async requestReturn(customerId, itemId, reason, ctx) {
    const item = await orderItemModel.findForCustomer(itemId, customerId);
    if (!item) throw ApiError.notFound('Item not found');
    const returns = await settingsService.get('returns');
    const product = await productModel.findById(item.productId);
    if (item.mode !== 'BUY' || !returns.allowBuyReturns)
      throw ApiError.badRequest('This item cannot be returned');
    if (!returns.returnableConditions.includes(product.condition))
      throw ApiError.badRequest('Items in this condition cannot be returned');
    if (!item.returnWindowEndsAt || item.returnWindowEndsAt < new Date())
      throw ApiError.badRequest('The return window for this item has closed');
    await transaction(async (tx) => {
      await transitionItem(tx, item, 'RETURN_REQUESTED', 'CUSTOMER', {
        actorId: customerId,
        note: reason,
        data: { returnReason: reason },
      });
      await syncOrderStatus(tx, item.orderId);
    });
    await auditService.record({
      ...ctx,
      action: AUDIT.ORDER_STATUS,
      entityType: 'order_item',
      entityId: itemId,
      metadata: { to: 'RETURN_REQUESTED' },
    });
  },
};
