/** Delivery executive view of a task: only what is needed to complete it. */
export const serializeTask = (t) => ({
  id: t.id,
  type: t.type,
  status: t.status,
  scheduledFor: t.scheduledFor,
  orderNumber: t.order?.orderNumber ?? null,
  paymentMethod: t.order?.paymentMethod ?? null,
  from: t.fromAddress,
  to: t.toAddress,
  codAmountPaise: t.codAmountPaise,
  requiresOtp: Boolean(t.otpHash),
  items: (t.items ?? []).map((x) => ({
    id: x.orderItem.id,
    title: x.orderItem.title ?? x.orderItem.titleSnapshot,
    size: x.orderItem.size,
    mode: x.orderItem.mode,
    status: x.orderItem.status,
    imageUrl: x.orderItem.imageUrl,
  })),
  codCollected: t.codCollection
    ? { amountPaise: t.codCollection.amountPaise, status: t.codCollection.status }
    : null,
  failureReason: t.failureReason,
  notes: t.notes,
  assignee: t.assignee
    ? {
        id: t.assignee.id,
        name: [t.assignee.firstName, t.assignee.lastName].filter(Boolean).join(' '),
      }
    : undefined,
  startedAt: t.startedAt,
  completedAt: t.completedAt,
  createdAt: t.createdAt,
});
