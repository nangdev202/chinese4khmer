import { env } from '../../config/env.js'

/** Currencies a KHQR can be issued in (ISO 4217). Catalog prices are always USD. */
export type PaymentCurrency = 'USD' | 'KHR'

export function enabledPaymentCurrencies(): PaymentCurrency[] {
  return env.BAKONG_PAYMENT_CURRENCIES
}

/**
 * Converts a USD order total into the amount charged in `currency`.
 * USD keeps cents; KHR has no subunit in practice, so it is rounded UP to BAKONG_KHR_ROUNDING
 * (e.g. $2.49 × 4,100 = 10,209 → ៛10,300) so the store never receives less than the USD price.
 */
export function convertFromUsd(usdAmount: number, currency: PaymentCurrency) {
  if (currency === 'USD') return Math.round(usdAmount * 100) / 100
  const riel = Math.round(usdAmount * env.BAKONG_KHR_PER_USD)
  return Math.ceil(riel / env.BAKONG_KHR_ROUNDING) * env.BAKONG_KHR_ROUNDING
}

/** Compares two money amounts at cent precision (works for both USD and KHR). */
export function amountsMatch(a: number, b: number) {
  return Math.round(a * 100) === Math.round(b * 100)
}
