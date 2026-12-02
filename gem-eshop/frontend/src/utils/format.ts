/** Date and money formatting shared by the account and admin panels. */

export function formatDateTime(value: string | undefined, locale = 'en-US') {
  if (!value) return '—'
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export function formatDate(value: string | undefined, locale = 'en-US') {
  if (!value) return '—'
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(value))
}

/** "5 minutes ago", "3 days ago" (falls back to the date after a week). */
export function timeAgo(value: string | undefined, locale = 'en-US') {
  if (!value) return '—'
  const seconds = Math.round((Date.parse(value) - Date.now()) / 1000)
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const abs = Math.abs(seconds)
  if (abs < 60) return format.format(seconds, 'second')
  if (abs < 3600) return format.format(Math.round(seconds / 60), 'minute')
  if (abs < 86_400) return format.format(Math.round(seconds / 3600), 'hour')
  if (abs < 7 * 86_400) return format.format(Math.round(seconds / 86_400), 'day')
  return formatDate(value, locale)
}

/** $12.50, ៛51,300 or 576 ⭐ (Telegram Stars). */
export function formatAmount(amount: number | undefined, currency = 'USD') {
  if (amount === undefined) return '—'
  if (currency === 'KHR') return `៛${Math.round(amount).toLocaleString('en-US')}`
  if (currency === 'XTR') return `${Math.round(amount).toLocaleString('en-US')} ⭐`
  if (currency === 'USD') return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(amount)
}

/** Compact dollars for chart axes: $0, $0.50, $950, $1.2k. */
export function formatCompactUsd(amount: number) {
  if (amount >= 1000) return `$${(amount / 1000).toFixed(amount >= 10_000 ? 0 : 1)}k`
  if (amount > 0 && amount < 10) return `$${amount.toFixed(amount < 1 ? 2 : 1)}`
  return `$${Math.round(amount)}`
}

export const paymentMethodNames: Record<string, string> = {
  khqr: 'KHQR',
  card: 'Card',
  telegram: 'Telegram',
  wallet: 'Wallet',
  cash: 'Cash',
}

/** Invoice number printed on receipts and invoices: GC-000019. */
export const invoiceNumber = (orderId: string) => `GC-${orderId.padStart(6, '0')}`
