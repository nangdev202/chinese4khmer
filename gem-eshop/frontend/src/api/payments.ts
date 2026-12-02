import type { PaymentCurrency, PaymentMethod, StoreOrder } from '../types/store'
import { apiRequest, jsonBody } from './client'

export type KhqrPayment = {
  qr: string
  reference: string
  expiresAt: string
  deeplink?: string
  merchantName?: string
  currency: PaymentCurrency
  /** Amount encoded in the QR, in `currency` (riel are whole numbers). */
  amount: number
  /** KHR per USD used for a KHR QR. */
  exchangeRate?: number
}

export type PaymentStatus = {
  status: StoreOrder['status']
  /** True when the current KHQR can no longer be paid and a new one is needed. */
  expired: boolean
  attemptFailed?: boolean
  /** True when automatic KHQR confirmation is paused (Bakong daily limit). */
  checksPaused?: boolean
  paidAt?: string
}

export type BakongPublicConfig = {
  enabled: boolean
  configured: boolean
  /** Currency of catalog prices and order totals (USD). */
  currency: string
  /** Currencies the customer can pay in. */
  currencies: PaymentCurrency[]
  khrPerUsd: number
  khrRounding: number
  merchantName?: string
}

export type PaymentsConfig = {
  methods: {
    khqr: BakongPublicConfig
    card: { enabled: boolean; currency: string }
    telegram: { enabled: boolean; currency: 'XTR' | 'USD'; starsPerUsd?: number }
    /** Missing on older APIs: treat as enabled. */
    wallet?: { enabled: boolean }
  }
}

export type HostedPayment = { url: string; expiresAt: string }
export type TelegramInvoice = HostedPayment & { amount: number; currency: 'XTR' | 'USD' }

/** /api/payments: KHQR, Stripe card and Telegram payments, plus status. */
export const paymentsApi = {
  config() {
    return apiRequest<PaymentsConfig>('/payments/config')
  },
  generateQr(orderId: string, currency: PaymentCurrency = 'USD') {
    return apiRequest<KhqrPayment>('/payments/bakong/qr', jsonBody('POST', { orderId, currency }))
  },
  stripeCheckout(orderId: string) {
    return apiRequest<HostedPayment>('/payments/stripe/checkout', jsonBody('POST', { orderId }))
  },
  telegramInvoice(orderId: string) {
    return apiRequest<TelegramInvoice>('/payments/telegram/invoice', jsonBody('POST', { orderId }))
  },
  /** Asks the server to verify open payments. `manual` = the customer pressed "check status". */
  /**
   * Payment status. Plain polls only read the order; 'manual' (the customer tapped "Check payment
   * status") and 'return' (back from the banking app) ask Bakong right away.
   */
  checkStatus(orderId: string, check?: 'manual' | 'return') {
    return apiRequest<PaymentStatus>('/payments/status', jsonBody('POST', { orderId, ...(check ? { check } : {}) }))
  },
}

export type { PaymentMethod }
