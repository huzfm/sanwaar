/**
 * Order item state machine. Each transition lists who may trigger it:
 *  SYSTEM (payments/jobs), OPS (manager/admin), EXEC (assigned delivery executive), CUSTOMER.
 * Services call `assertTransition` before every status change.
 */
const T = (to, by) => ({ to, by });

export const ITEM_TRANSITIONS = {
  PENDING_PAYMENT: [T('CONFIRMED', ['SYSTEM']), T('CANCELLED', ['SYSTEM', 'CUSTOMER', 'OPS'])],
  CONFIRMED: [T('PICKED_FROM_VENDOR', ['EXEC', 'OPS']), T('CANCELLED', ['CUSTOMER', 'OPS'])],
  PICKED_FROM_VENDOR: [T('AT_HUB_QC', ['EXEC', 'OPS'])],
  // EXEC: the assigned executive starts the delivery task (created only after a QC pass).
  AT_HUB_QC: [T('OUT_FOR_DELIVERY', ['OPS', 'SYSTEM', 'EXEC']), T('QC_FAILED', ['OPS'])],
  QC_FAILED: [T('RETURNED_TO_VENDOR', ['EXEC', 'OPS']), T('CANCELLED', ['OPS'])],
  OUT_FOR_DELIVERY: [T('DELIVERED', ['EXEC', 'OPS']), T('AT_HUB_QC', ['EXEC', 'OPS'])],
  DELIVERED: [
    T('RETURN_SCHEDULED', ['SYSTEM', 'OPS']), // rentals
    T('RETURN_REQUESTED', ['CUSTOMER']), // purchases within return window
    T('COMPLETED', ['SYSTEM', 'OPS']),
    T('DISPUTED', ['CUSTOMER', 'OPS']),
  ],
  RETURN_REQUESTED: [T('RETURN_APPROVED', ['OPS']), T('DELIVERED', ['OPS'])],
  RETURN_APPROVED: [T('PICKED_UP', ['EXEC', 'OPS'])],
  RETURN_SCHEDULED: [T('PICKED_UP', ['EXEC', 'OPS']), T('DISPUTED', ['OPS'])],
  PICKED_UP: [T('RETURN_QC', ['EXEC', 'OPS'])],
  RETURN_QC: [
    T('COMPLETED', ['OPS']),
    T('REFUNDED', ['OPS']),
    T('DISPUTED', ['OPS']),
    T('RETURNED_TO_VENDOR', ['OPS', 'EXEC']),
  ],
  RETURNED_TO_VENDOR: [T('COMPLETED', ['OPS', 'EXEC']), T('REFUNDED', ['OPS', 'EXEC'])],
  DISPUTED: [T('COMPLETED', ['OPS']), T('REFUNDED', ['OPS']), T('RETURN_QC', ['OPS'])],
  COMPLETED: [],
  REFUNDED: [],
  CANCELLED: [],
};

/** Statuses during which the item is physically with Sanwaar or the customer (blocks selling). */
export const ACTIVE_ITEM_STATUSES = [
  'CONFIRMED',
  'PICKED_FROM_VENDOR',
  'AT_HUB_QC',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'RETURN_REQUESTED',
  'RETURN_APPROVED',
  'RETURN_SCHEDULED',
  'PICKED_UP',
  'RETURN_QC',
  'DISPUTED',
];

export const TERMINAL_ITEM_STATUSES = ['COMPLETED', 'REFUNDED', 'CANCELLED'];

/** Customer-facing labels; internal steps like vendor pickup are phrased without vendor mention. */
export const CUSTOMER_STATUS_LABEL = {
  PENDING_PAYMENT: 'Awaiting payment',
  CONFIRMED: 'Confirmed',
  PICKED_FROM_VENDOR: 'Being prepared',
  AT_HUB_QC: 'Quality check',
  QC_FAILED: 'Being prepared',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  RETURN_REQUESTED: 'Return requested',
  RETURN_APPROVED: 'Return approved',
  RETURN_SCHEDULED: 'Return pickup scheduled',
  PICKED_UP: 'Picked up',
  RETURN_QC: 'Return check',
  RETURNED_TO_VENDOR: 'Return check',
  COMPLETED: 'Completed',
  REFUNDED: 'Refunded',
  CANCELLED: 'Cancelled',
  DISPUTED: 'Under review',
};

/**
 * @param {string} from @param {string} to @param {'SYSTEM'|'OPS'|'EXEC'|'CUSTOMER'} actor
 */
export function canTransition(from, to, actor) {
  return (ITEM_TRANSITIONS[from] ?? []).some((t) => t.to === to && t.by.includes(actor));
}
