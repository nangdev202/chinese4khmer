import type { TimelineEntry } from '../../components/panel/Timeline'
import type { OrderEvent } from '../../types/admin'
import { formatAmount, paymentMethodNames } from '../../utils/format'

export const ORDER_STATUSES = ['Awaiting payment', 'Paid', 'Failed'] as const

/** Statuses an admin may move an order to (mirrors backend/src/services/orderStatus.ts). */
export const allowedTransitions: Record<string, string[]> = {
  'Awaiting payment': ['Paid', 'Failed'],
  Failed: ['Awaiting payment', 'Paid'],
  Paid: ['Failed'],
}

export function methodName(method?: string) {
  return method ? paymentMethodNames[method] ?? method : 'KHQR'
}

function charged(event: OrderEvent) {
  return event.amount !== undefined ? formatAmount(event.amount, event.currency) : ''
}

function meta(event: OrderEvent, key: string) {
  const value = event.metadata?.[key]
  return typeof value === 'string' && value ? value : undefined
}

/** Admin wording for every order event type. */
export function describeAdminEvent(event: OrderEvent): TimelineEntry {
  const method = event.paymentMethod ? methodName(event.paymentMethod) : undefined
  const by = event.source === 'admin' ? ' · by admin' : event.source ? ` · ${event.source}` : ''
  switch (event.type) {
    case 'order.created':
      return { title: `Order placed · ${charged(event)}`, detail: event.message }
    case 'payment.started':
      return { title: `Payment started · ${method ?? ''} ${charged(event)}`.trim() }
    case 'payment.paid': {
      const details = [meta(event, 'payer') && `Payer ${meta(event, 'payer')}`, meta(event, 'transactionId') && `Txn ${meta(event, 'transactionId')}`]
      return { title: `Payment received · ${charged(event)}${method ? ` via ${method}` : ''}`, detail: details.filter(Boolean).join(' · ') || undefined }
    }
    case 'payment.failed':
      return { title: `Payment failed${method ? ` (${method})` : ''}`, detail: event.message }
    case 'payment.expired':
      return { title: `Payment attempt expired${method ? ` (${method})` : ''}` }
    case 'payment.mismatch':
      return { title: 'Payment does not match the order', detail: event.message }
    case 'payment.refunded':
      return { title: `Refunded · ${charged(event)}`, detail: event.message }
    case 'order.status_changed':
      return {
        title: `Status ${event.fromStatus ?? '—'} → ${event.toStatus ?? '—'}${by}`,
        detail: event.message ? `Note: ${event.message}` : undefined,
        tone: event.toStatus === 'Paid' ? 'good' : event.toStatus === 'Failed' ? 'critical' : 'neutral',
      }
    case 'order.delivered':
      return { title: `Delivered: ${event.message ?? 'item'}${by}` }
    case 'order.delivery_reset':
      return { title: `Delivery reset: ${event.message ?? 'item'}${by}`, tone: 'warning' }
    default:
      return { title: event.type, detail: event.message }
  }
}
