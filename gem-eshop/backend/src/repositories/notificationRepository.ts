import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { iso, pageWindow, type PageRequest, type Paged } from '../utils/validation.js'
import type { Db } from './orderEventRepository.js'

export type PendingNotification = {
  id: number
  channel: string
  recipient: string
  body: string
  attempts: number
}

type NotificationRow = RowDataPacket & PendingNotification

/** A queued alert as shown in the admin panel. */
export type NotificationRecord = {
  id: string
  channel: string
  recipient: string
  eventId?: string
  orderId?: string
  eventType?: string
  body: string
  status: string
  attempts: number
  lastError?: string
  nextAttemptAt?: string
  sentAt?: string
  createdAt: string
}

type NotificationRecordRow = RowDataPacket & {
  id: number
  channel: string
  recipient: string
  eventId: number | null
  orderId: number | null
  eventType: string | null
  body: string
  status: string
  attempts: number
  lastError: string | null
  nextAttemptAt: Date | string | null
  sentAt: Date | string | null
  createdAt: Date | string
}

/** Gives up after this many failed deliveries. */
export const MAX_NOTIFICATION_ATTEMPTS = 8

export const notificationRepository = {
  async enqueue(db: Db, notification: { channel: string; recipient: string; body: string; eventId?: number }) {
    const [result] = await db.execute<ResultSetHeader>(
      'INSERT INTO notifications (channel, recipient, eventId, body) VALUES (?, ?, ?, ?)',
      [notification.channel, notification.recipient, notification.eventId ?? null, notification.body],
    )
    return result.insertId
  },

  /** Pending notifications whose next attempt is due, oldest first. */
  async listDue(limit: number): Promise<PendingNotification[]> {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<NotificationRow[]>(
      `SELECT id, channel, recipient, body, attempts FROM notifications
       WHERE status = 'Pending' AND nextAttemptAt <= NOW()
       ORDER BY id LIMIT ?`,
      [limit],
    )
    return rows
  },

  async markSent(id: number) {
    const pool = await getMySQLPool()
    await pool.execute(
      "UPDATE notifications SET status = 'Sent', sentAt = NOW(), attempts = attempts + 1, lastError = NULL WHERE id = ?",
      [id],
    )
  },

  /** Records a failed delivery and schedules a retry with exponential backoff (30s, 1m, 2m … ~1h). */
  async markFailed(id: number, attempts: number, error: string) {
    const pool = await getMySQLPool()
    const nextAttempts = attempts + 1
    const giveUp = nextAttempts >= MAX_NOTIFICATION_ATTEMPTS
    const delaySeconds = Math.min(3600, 30 * 2 ** (nextAttempts - 1))
    await pool.execute(
      `UPDATE notifications
       SET attempts = ?, lastError = ?, status = ?, nextAttemptAt = DATE_ADD(NOW(), INTERVAL ? SECOND)
       WHERE id = ?`,
      [nextAttempts, error.slice(0, 500), giveUp ? 'Failed' : 'Pending', delaySeconds, id],
    )
  },

  async search(filter: PageRequest & { status?: string }): Promise<Paged<NotificationRecord>> {
    const where = filter.status ? 'WHERE n.status = ?' : ''
    const values = filter.status ? [filter.status] : []
    const { limit, offset } = pageWindow(filter)
    const pool = await getMySQLPool()
    const [rows] = await pool.query<NotificationRecordRow[]>(
      `SELECT n.*, e.orderId, e.type AS eventType
       FROM notifications n LEFT JOIN order_events e ON e.id = n.eventId
       ${where} ORDER BY n.id DESC LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    )
    const [count] = await pool.query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM notifications n ${where}`,
      values,
    )
    return {
      items: rows.map((row) => ({
        id: String(row.id),
        channel: row.channel,
        recipient: row.recipient,
        eventId: row.eventId === null ? undefined : String(row.eventId),
        orderId: row.orderId === null ? undefined : String(row.orderId),
        eventType: row.eventType ?? undefined,
        body: row.body,
        status: row.status,
        attempts: row.attempts,
        lastError: row.lastError ?? undefined,
        nextAttemptAt: row.status === 'Pending' ? iso(row.nextAttemptAt) : undefined,
        sentAt: iso(row.sentAt),
        createdAt: iso(row.createdAt)!,
      })),
      total: Number(count[0]?.total ?? 0),
      page: filter.page,
      pageSize: filter.pageSize,
    }
  },

  /** Queues a failed (or pending) notification for immediate redelivery with a fresh retry budget. */
  async retry(id: string) {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>(
      "UPDATE notifications SET status = 'Pending', attempts = 0, nextAttemptAt = NOW() WHERE id = ? AND status <> 'Sent'",
      [id],
    )
    return result.affectedRows > 0
  },

  async countByStatus() {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<(RowDataPacket & { status: string; total: number })[]>(
      'SELECT status, COUNT(*) AS total FROM notifications GROUP BY status',
    )
    return Object.fromEntries(rows.map((row) => [row.status, Number(row.total)])) as Record<string, number>
  },
}
