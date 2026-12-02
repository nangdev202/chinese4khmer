import type { OrderStatus } from '../../types/payments.js'

/** Result of asking a provider about one payment attempt. */
export type AttemptCheck =
  | { kind: 'paid'; paidAt: Date }
  | { kind: 'pending' }
  | { kind: 'failed' }
  | { kind: 'expired' }
  /** The provider cannot be asked right now (Bakong daily quota); retried later. */
  | { kind: 'paused' }

export type PaymentSyncResult = {
  status: OrderStatus
  /** True when the current KHQR can no longer be paid and a new one is needed. */
  expired: boolean
  /** True when Bakong reported the latest KHQR transfer attempt as failed. */
  attemptFailed?: boolean
  /** True when automatic KHQR confirmation is paused (Bakong daily quota reached). */
  checksPaused?: boolean
  paidAt?: string
}
