import { HttpError } from '../errors/httpError.js'
import type { OrderStatus } from '../types/payments.js'

/**
 * Allowed order status transitions.
 * - Awaiting payment → Paid (payment confirmed) or Failed (cancelled/failed)
 * - Failed → Awaiting payment (customer retries) or Paid (late payment confirmed by admin)
 * - Paid → Failed (admin only: refund or dispute)
 */
const transitions: Record<OrderStatus, OrderStatus[]> = {
  'Awaiting payment': ['Paid', 'Failed'],
  Failed: ['Awaiting payment', 'Paid'],
  Paid: ['Failed'],
}

export function assertTransition(from: string, to: OrderStatus) {
  if (from === to) throw new HttpError(409, `Order is already ${to}`)
  if (!(transitions[from as OrderStatus] ?? []).includes(to)) {
    throw new HttpError(409, `Order cannot change from ${from} to ${to}`)
  }
}
