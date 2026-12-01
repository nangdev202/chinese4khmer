import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../db.js'

export type OrderItem = {
  productId: string
  productName: string
  unitPrice: number
  playerId?: string
}

type OrderRow = RowDataPacket & {
  id: number
  userId: number
  name: string
  email: string
  itemCount: number
  total: number
  status: string
  paymentReference: string | null
  paymentQr: string | null
  createdAt: Date | string
  updatedAt: Date | string
}

type OrderSummary = {
  id: string
  userId: string
  name: string
  email: string
  itemCount: number
  total: number
  status: string
  paymentReference?: string
  paymentQr?: string
  createdAt: string
}

function parseOrderId(id: string): number | undefined {
  if (!/^[1-9]\d*$/.test(id)) return undefined
  const parsed = Number(id)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

function toOrder(row: OrderRow): OrderSummary {
  return {
    id: String(row.id),
    userId: String(row.userId),
    name: row.name,
    email: row.email,
    itemCount: row.itemCount,
    total: Number(row.total),
    status: row.status,
    paymentReference: row.paymentReference ?? undefined,
    paymentQr: row.paymentQr ?? undefined,
    createdAt: new Date(row.createdAt).toISOString(),
  }
}

export const orderRepository = {
  async create(order: {
    userId: number
    name: string
    email: string
    items: OrderItem[]
    total: number
  }): Promise<OrderSummary> {
    const pool = await getMySQLPool()
    const connection = await pool.getConnection()
    try {
      await connection.beginTransaction()
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO orders (userId, name, email, itemCount, total, status)
         VALUES (?, ?, ?, ?, ?, 'Awaiting payment')`,
        [order.userId, order.name, order.email, order.items.length, order.total],
      )
      for (const item of order.items) {
        const [itemResult] = await connection.execute<ResultSetHeader>(
          `INSERT INTO order_items (orderId, productId, productName, unitPrice, playerId)
           VALUES (?, ?, ?, ?, ?)`,
          [result.insertId, item.productId, item.productName, item.unitPrice, item.playerId ?? null],
        )
        await connection.execute(
          'INSERT INTO digital_deliveries (orderItemId) VALUES (?)',
          [itemResult.insertId],
        )
      }
      const [rows] = await connection.execute<OrderRow[]>(
        'SELECT * FROM orders WHERE id = ?',
        [result.insertId],
      )
      const createdOrder = rows[0]
      if (!createdOrder) throw new Error('Created order could not be loaded')
      await connection.commit()
      return toOrder(createdOrder)
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  },

  async listByUser(userId: string): Promise<OrderSummary[]> {
    const numericUserId = parseOrderId(userId)
    if (!numericUserId) return []
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<OrderRow[]>(
      'SELECT * FROM orders WHERE userId = ? ORDER BY createdAt DESC',
      [numericUserId],
    )
    return rows.map(toOrder)
  },

  async listAll(): Promise<OrderSummary[]> {
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<OrderRow[]>(
      'SELECT * FROM orders ORDER BY createdAt DESC LIMIT 500',
    )
    return rows.map(toOrder)
  },

  async findOwnedOrder(orderId: string, userId: string) {
    const numericOrderId = parseOrderId(orderId)
    const numericUserId = parseOrderId(userId)
    if (!numericOrderId || !numericUserId) return undefined
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<OrderRow[]>(
      'SELECT * FROM orders WHERE id = ? AND userId = ?',
      [numericOrderId, numericUserId],
    )
    const order = rows[0]
    return order
      ? {
          ...toOrder(order),
          total: Number(order.total),
        }
      : undefined
  },

  async updatePayment(orderId: string, reference: string | null, qr: string) {
    const numericOrderId = parseOrderId(orderId)
    if (!numericOrderId) return
    const connection = await getMySQLPool()
    await connection.execute(
      'UPDATE orders SET paymentReference = ?, paymentQr = ? WHERE id = ?',
      [reference, qr, numericOrderId],
    )
  },

  async updatePaymentStatus(orderId: string, status: 'Paid' | 'Failed') {
    const numericOrderId = parseOrderId(orderId)
    if (!numericOrderId) return false
    const connection = await getMySQLPool()
    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE orders SET status = ? WHERE id = ? AND status = 'Awaiting payment'`,
      [status, numericOrderId],
    )
    return result.affectedRows > 0
  },

  async findStatus(orderId: string): Promise<string | undefined> {
    const numericOrderId = parseOrderId(orderId)
    if (!numericOrderId) return undefined
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<OrderRow[]>(
      'SELECT * FROM orders WHERE id = ?',
      [numericOrderId],
    )
    return rows[0]?.status
  },

  async updateAdminStatus(orderId: string, status: 'Awaiting payment' | 'Paid' | 'Failed') {
    const numericOrderId = parseOrderId(orderId)
    if (!numericOrderId) return undefined
    const connection = await getMySQLPool()
    await connection.execute(
      'UPDATE orders SET status = ? WHERE id = ?',
      [status, numericOrderId],
    )
    const [rows] = await connection.execute<OrderRow[]>(
      'SELECT * FROM orders WHERE id = ?',
      [numericOrderId],
    )
    return rows[0] ? toOrder(rows[0]) : undefined
  },
}
