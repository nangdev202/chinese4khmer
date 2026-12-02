import { env } from '../../config/env.js'
import type { OrderEventInput } from '../../repositories/orderEventRepository.js'
import { paymentMethodLabel, type PaymentMethod } from '../../types/payments.js'
import { escapeHtml } from './telegramBot.js'

/** Event types that can produce admin alerts (enable them with TELEGRAM_ALERT_EVENTS). */
export const ALERT_EVENT_TYPES = [
  'order.created',
  'payment.started',
  'payment.paid',
  'payment.failed',
  'payment.expired',
  'payment.mismatch',
  'payment.refunded',
  'order.status_changed',
  'order.delivered',
  'support.created',
  'support.reply',
  'stock.low',
] as const

const titles: Record<string, string> = {
  'order.created': '🛒 New order',
  'payment.started': '⏳ Payment started',
  'payment.paid': '✅ Payment received',
  'payment.failed': '❌ Payment failed',
  'payment.expired': '⌛ Payment expired',
  'payment.mismatch': '⚠️ Payment does not match order',
  'payment.refunded': '↩️ Payment refunded',
  'order.status_changed': '🔄 Order status changed',
  'order.delivered': '📦 Order item delivered',
}

function adminLink(path: string) {
  const appUrl = env.APP_URL.replace(/\/+$/, '')
  return /^https:\/\//.test(appUrl) ? `<a href="${appUrl}${path}">Open in admin</a>` : undefined
}

/** Telegram (HTML) message for a new support ticket or a customer reply. */
export function formatSupportAlert(
  type: 'support.created' | 'support.reply',
  ticket: { id: string; subject: string; name: string; email: string; orderId?: string },
  body: string,
) {
  const lines = [
    `<b>${type === 'support.created' ? '💬 New support ticket' : '💬 Customer replied'}</b>`,
    `Ticket <b>#${escapeHtml(ticket.id)}</b>: ${escapeHtml(ticket.subject)}`,
    `From: ${escapeHtml(ticket.name)} (${escapeHtml(ticket.email)})`,
  ]
  if (ticket.orderId) lines.push(`Order: #${escapeHtml(ticket.orderId)}`)
  lines.push('', escapeHtml(body.length > 600 ? `${body.slice(0, 600)}…` : body))
  const link = adminLink(`/admin/support/${ticket.id}`)
  if (link) lines.push(link)
  return lines.join('\n')
}

export function alertEnabled(type: string) {
  return env.TELEGRAM_ALERT_EVENTS.split(',').map((item) => item.trim()).includes(type)
}

function money(amount: number, currency: string) {
  if (currency === 'KHR') return `៛${Math.round(amount).toLocaleString('en-US')}`
  if (currency === 'XTR') return `${Math.round(amount).toLocaleString('en-US')} ⭐`
  if (currency === 'USD') return `$${amount.toFixed(2)}`
  return `${amount.toFixed(2)} ${currency}`
}

/** Telegram (HTML) message for an order event. */
export function formatAlert(
  event: OrderEventInput,
  order: { name: string; email: string; total: number; status: string; paymentMethod: string | null },
) {
  const method = (event.paymentMethod ?? order.paymentMethod) as PaymentMethod | null
  const lines = [
    `<b>${titles[event.type] ?? escapeHtml(event.type)}</b>`,
    `Order <b>#${event.orderId}</b> · ${money(order.total, 'USD')}`,
    `Customer: ${escapeHtml(order.name)} (${escapeHtml(order.email)})`,
  ]
  if (method) lines.push(`Method: ${paymentMethodLabel[method] ?? escapeHtml(method)}`)
  if (event.amount != null && event.currency && !(event.currency === 'USD' && event.amount === order.total)) {
    lines.push(`Charged: ${money(event.amount, event.currency)}`)
  }
  if (event.fromStatus || event.toStatus) {
    lines.push(`Status: ${escapeHtml(event.fromStatus ?? '—')} → <b>${escapeHtml(event.toStatus ?? order.status)}</b>`)
  }
  if (event.message) lines.push(escapeHtml(event.message))
  const payer = event.metadata?.payer
  if (typeof payer === 'string' && payer) lines.push(`Payer: ${escapeHtml(payer)}`)
  const txn = event.metadata?.transactionId
  if (typeof txn === 'string' && txn) lines.push(`Txn: <code>${escapeHtml(txn)}</code>`)
  lines.push(`Source: ${event.source}`)
  const link = adminLink(`/admin/orders/${event.orderId}`)
  if (link) lines.push(link)
  return lines.join('\n')
}
