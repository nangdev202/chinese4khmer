export function formatPrice(price: number, options: { currency?: string; showSymbol?: boolean } = {}) {
  const currency = options.currency ?? 'USD'
  const showSymbol = options.showSymbol ?? true
  const formatted = price.toFixed(2)

  // Add thousand separator for larger amounts
  const parts = formatted.split('.')
  const integerPart = Number(parts[0]).toLocaleString('en-US')
  const decimalPart = parts[1]

  let result = ''
  if (showSymbol && currency === 'USD') {
    result += '$'
  }
  result += integerPart
  if (decimalPart) {
    result += `.${decimalPart}`
  }
  if (currency !== 'USD') {
    result += ` ${currency}`
  }

  return result
}

/**
 * Formats an amount in the currency it is charged in: `$12.50` or `៛51,300`.
 * Riel have no subunit in practice, so KHR is shown without decimals.
 */
export function formatMoney(amount: number, currency: 'USD' | 'KHR') {
  if (currency === 'KHR') return `៛${Math.round(amount).toLocaleString('en-US')}`
  return formatPrice(amount)
}

/** Mirrors the API's conversion: USD × rate, rounded up to `rounding` riel. */
export function estimateRiel(usdAmount: number, khrPerUsd: number, rounding: number) {
  const riel = Math.round(usdAmount * khrPerUsd)
  return Math.ceil(riel / rounding) * rounding
}

/** True when `value` has at most 2 decimals. Floats make 10.15 * 100 = 1014.9999…, so exact equality is wrong. */
export const isWholeCents = (value: number) => Number.isFinite(value) && Math.abs(Math.round(value * 100) - value * 100) < 1e-6
