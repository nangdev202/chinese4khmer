import { env } from '../../config/env.js'
import { getMySQLPool } from '../../database/pool.js'
import { notificationRepository } from '../../repositories/notificationRepository.js'
import { alertEnabled } from './alertMessages.js'
import { kickNotifications } from './notificationDispatcher.js'

export function adminAlertsConfigured() {
  return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_ADMIN_CHAT_ID)
}

/**
 * Queues a Telegram alert to the admin chat that is not tied to an order event
 * (support tickets, test messages). `type` must be enabled in TELEGRAM_ALERT_EVENTS unless forced.
 */
export async function queueAdminAlert(type: string, body: string, { force = false } = {}) {
  if (!adminAlertsConfigured() || (!force && !alertEnabled(type))) return false
  await notificationRepository.enqueue(await getMySQLPool(), {
    channel: 'telegram',
    recipient: env.TELEGRAM_ADMIN_CHAT_ID!,
    body,
  })
  kickNotifications()
  return true
}
