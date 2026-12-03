/** Order lifecycle. Totals are always USD; see services/orderStatus.ts for allowed transitions. */
export type OrderStatus = 'Awaiting payment' | 'Paid' | 'Failed'

/** How the customer pays. Each method is backed by one provider. */
export type PaymentMethod = 'khqr' | 'card' | 'telegram'
/**
 * Wallet spending is an order payment method, but not an external provider attempt.
 * `cash` is only used by the in-store POS (taken at the counter by staff).
 */
export type OrderPaymentMethod = PaymentMethod | 'wallet' | 'cash'
export type PaymentProvider = 'Bakong' | 'Stripe' | 'Telegram'

export const PAYMENT_METHODS: readonly PaymentMethod[] = ['khqr', 'card', 'telegram']

export const providerForMethod: Record<PaymentMethod, PaymentProvider> = {
  khqr: 'Bakong',
  card: 'Stripe',
  telegram: 'Telegram',
}

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  khqr: 'Bakong KHQR',
  card: 'Card (Stripe)',
  telegram: 'Telegram',
}

/** Who caused an order event. */
export type EventSource = 'customer' | 'admin' | 'system' | 'reconciler' | 'stripe' | 'telegram' | 'bakong'

/** Order payment details summed up for API responses */
export type OrderPaymentSummary = {
  method: OrderPaymentMethod
  provider: PaymentProvider
  amount: number
  currency: string
  status: OrderStatus
}

/** Payment attempt metadata */
export type PaymentAttempt = {
  id: string
  orderId: string
  provider: PaymentProvider
  method: PaymentMethod
  amount: number
  currency: string
  status: OrderStatus
  startedAt: string
  completedAt?: string
  providerTxnId?: string
  failureReason?: string
}

/** Refund status and details */
export type RefundStatus = 'Pending' | 'Processing' | 'Completed' | 'Failed'
export type Refund = {
  id: string
  orderId: string
  provider: PaymentProvider
  amount: number
  currency: string
  status: RefundStatus
  providerRefundId?: string
  createdAt: string
}

/** Webhook event types for consistent handling */
export type WebhookEventType =
  | 'order.created'
  | 'order.status_changed'
  | 'payment.paid'
  | 'payment.failed'
  | 'payment.refunded'
  | 'payment.mismatch'
  | 'support.created'
  | 'support.reply'
  | 'stock.low'

/** Customer payment method on file */
export type SavedPaymentMethod = {
  id: string
  label: string
  provider: PaymentProvider
  last4?: string
  isDefault: boolean
}
