import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import type { EventSource, OrderPaymentMethod } from '../types/payments.js'
import { pageWindow, type PageRequest, type Paged } from '../utils/validation.js'

export type OrderEventInput = {
  orderId: string | number
  type: string
  fromStatus?: string | null
  toStatus?: string | null
  paymentMethod?: OrderPaymentMethod | null
  amount?: number | null
  currency?: string | null
  source: EventSource
  actorUserId?: string | number | null
  message?: string | null
  metadata?: Record<string, unknown> | null
}

export type OrderEvent = {
  id: string
  orderId: string
  type: string
  fromStatus?: string
  toStatus?: string
  paymentMethod?: string
  amount?: number
  currency?: string
  source: string
  actorUserId?: string
  message?: string
  metadata?: Record<string, unknown>
  createdAt: string
}

type EventRow = RowDataPacket & {
  id: number
  orderId: number
  type: string
  fromStatus: string | null
  toStatus: string | null
  paymentMethod: string | null
  amount: number | string | null
  currency: string | null
  source: string
  actorUserId: number | null
  message: string | null
  metadata: unknown
  createdAt: Date | string
}

export type Db = Pool | PoolConnection

/** An event in the store-wide activity feed, with who it concerns and who did it. */
export type ActivityEvent = OrderEvent & { customerName: string; customerEmail: string; actorName?: string }

function toEvent(row: EventRow): OrderEvent {
  return {
    id: String(row.id),
    orderId: String(row.orderId),
    type: row.type,
    fromStatus: row.fromStatus ?? undefined,
    toStatus: row.toStatus ?? undefined,
    paymentMethod: row.paymentMethod ?? undefined,
    amount: row.amount === null ? undefined : Number(row.amount),
    currency: row.currency ?? undefined,
    source: row.source,
    actorUserId: row.actorUserId === null ? undefined : String(row.actorUserId),
    message: row.message ?? undefined,
    metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : (row.metadata as Record<string, unknown> | null) ?? undefined,
    createdAt: new Date(row.createdAt).toISOString(),
  }
}

export const orderEventRepository = {
  async insert(db: Db, event: OrderEventInput) {
    const [result] = await db.execute<ResultSetHeader>(
      `INSERT INTO order_events
       (orderId, type, fromStatus, toStatus, paymentMethod, amount, currency, source, actorUserId, message, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        event.orderId,
        event.type,
        event.fromStatus ?? null,
        event.toStatus ?? null,
        event.paymentMethod ?? null,
        event.amount ?? null,
        event.currency ?? null,
        event.source,
        event.actorUserId ?? null,
        event.message?.slice(0, 500) ?? null,
        event.metadata ? JSON.stringify(event.metadata) : null,
      ],
    )
    return result.insertId
  },

  async listByOrder(orderId: string): Promise<OrderEvent[]> {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<EventRow[]>(
      'SELECT * FROM order_events WHERE orderId = ? ORDER BY createdAt, id',
      [orderId],
    )
    return rows.map(toEvent)
  },

  /** Store-wide activity feed, newest first. `type` may be a prefix such as "payment.". */
  async search(filter: PageRequest & { type?: string; source?: string; q?: string }): Promise<Paged<ActivityEvent>> {
    const conditions: string[] = []
    const values: (string | number)[] = []
    if (filter.type) {
      conditions.push(filter.type.endsWith('.') ? 'e.type LIKE ?' : 'e.type = ?')
      values.push(filter.type.endsWith('.') ? `${filter.type}%` : filter.type)
    }
    if (filter.source) {
      conditions.push('e.source = ?')
      values.push(filter.source)
    }
    if (filter.q) {
      const orderNumber = filter.q.replace(/^#/, '')
      if (/^\d+$/.test(orderNumber)) {
        conditions.push('e.orderId = ?')
        values.push(Number(orderNumber))
      } else {
        conditions.push('(o.email LIKE ? OR o.name LIKE ? OR e.message LIKE ?)')
        values.push(`%${filter.q}%`, `%${filter.q}%`, `%${filter.q}%`)
      }
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const { limit, offset } = pageWindow(filter)
    const pool = await getMySQLPool()
    const [rows] = await pool.query<(EventRow & { customerName: string; customerEmail: string; actorName: string | null })[]>(
      `SELECT e.*, o.name AS customerName, o.email AS customerEmail, u.name AS actorName
       FROM order_events e
       JOIN orders o ON o.id = e.orderId
       LEFT JOIN users u ON u.id = e.actorUserId
       ${where} ORDER BY e.createdAt DESC, e.id DESC LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    )
    const [count] = await pool.query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM order_events e JOIN orders o ON o.id = e.orderId ${where}`,
      values,
    )
    return {
      items: rows.map((row) => ({
        ...toEvent(row),
        customerName: row.customerName,
        customerEmail: row.customerEmail,
        actorName: row.actorName ?? undefined,
      })),
      total: Number(count[0]?.total ?? 0),
      page: filter.page,
      pageSize: filter.pageSize,
    }
  },
}
