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
