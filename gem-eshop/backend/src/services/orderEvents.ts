import type { RowDataPacket } from 'mysql2/promise'
import { env } from '../config/env.js'
import { getMySQLPool } from '../database/pool.js'
import { notificationRepository } from '../repositories/notificationRepository.js'
import { orderEventRepository, type Db, type OrderEventInput } from '../repositories/orderEventRepository.js'
import { alertEnabled, formatAlert } from './notifications/alertMessages.js'
import { kickNotifications } from './notifications/notificationDispatcher.js'

type OrderSnapshot = RowDataPacket & { name: string; email: string; total: number; status: string; paymentMethod: string | null }

/**
 * Records an order event and, when enabled, queues the admin alert for it.
 * Pass the transaction's connection so the event, the alert, and the change that caused them
 * commit (or roll back) together. Call `flushOrderEvents()` after committing.
 */
export async function recordOrderEvent(db: Db, event: OrderEventInput) {
  const eventId = await orderEventRepository.insert(db, event)
  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_ADMIN_CHAT_ID && alertEnabled(event.type)) {
    const [rows] = await db.execute<OrderSnapshot[]>(
      'SELECT name, email, total, status, paymentMethod FROM orders WHERE id = ?',
      [event.orderId],
    )
    const order = rows[0]
    if (order) {
      await notificationRepository.enqueue(db, {
        channel: 'telegram',
        recipient: env.TELEGRAM_ADMIN_CHAT_ID,
        eventId,
        body: formatAlert(event, { ...order, total: Number(order.total) }),
      })
    }
  }
  return eventId
}

/** Records an event outside any transaction and sends its alert right away. */
export async function recordOrderEventNow(event: OrderEventInput) {
  const eventId = await recordOrderEvent(await getMySQLPool(), event)
  flushOrderEvents()
  return eventId
}

/** Delivers alerts queued by committed events without waiting for the next dispatcher tick. */
export function flushOrderEvents() {
  kickNotifications()
}
