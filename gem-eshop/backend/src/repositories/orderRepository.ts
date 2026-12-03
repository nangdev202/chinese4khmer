import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { HttpError } from '../errors/httpError.js'
import { recordOrderEvent } from '../services/orderEvents.js'
import { orderEventRepository } from './orderEventRepository.js'
import { assertTransition } from '../services/orderStatus.js'
import type { OrderPaymentMethod, OrderStatus, PaymentMethod } from '../types/payments.js'
import { iso, orderBy, pageWindow, type PageRequest, type Paged } from '../utils/validation.js'
import { promotionRepository } from './promotionRepository.js'
import { inventoryRepository } from './inventoryRepository.js'
import { insertWalletEntry, lockWalletBalance } from './walletRepository.js'

export type OrderItem = {
  productId: string
  productName: string
  /** What the customer pays for the item (after any automatic sale). */
  unitPrice: number
  /** Price before the sale; defaults to unitPrice. */
  listPrice?: number
  /** The automatic sale that set unitPrice. */
  promotionId?: string
  playerId?: string
}

type OrderRow = RowDataPacket & {
  id: number
  userId: number
  name: string
  email: string
  itemCount: number
  orderType: string
  total: number
  status: string
  paymentReference: string | null
  paymentQr: string | null
  paymentExpiresAt: Date | string | null
  paymentDeeplink: string | null
  paymentCurrency: string | null
  paymentAmount: number | string | null
  paymentMethod: string | null
  paidAt: Date | string | null
  subtotal?: number | string | null
  discountTotal?: number | string | null
  promotionCode?: string | null
  createdAt: Date | string
  updatedAt: Date | string
}

export type OrderSummary = {
  id: string
  userId: string
  name: string
  email: string
  itemCount: number
  orderType: 'purchase' | 'wallet_topup'
  total: number
  status: string
  paymentReference?: string
  paymentQr?: string
  paymentExpiresAt?: string
  paymentDeeplink?: string
  paymentCurrency?: 'USD' | 'KHR'
  paymentAmount?: number
  paymentMethod?: OrderPaymentMethod
  paidAt?: string
  /** Set when a cart discount was applied: total = subtotal - discount. */
  subtotal?: number
  discount?: number
  promotionCode?: string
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
    orderType: row.orderType === 'wallet_topup' ? 'wallet_topup' : 'purchase',
    total: Number(row.total),
    status: row.status,
    paymentReference: row.paymentReference ?? undefined,
    paymentQr: row.paymentQr ?? undefined,
    paymentExpiresAt: row.paymentExpiresAt
      ? new Date(row.paymentExpiresAt).toISOString()
      : undefined,
    paymentDeeplink: row.paymentDeeplink ?? undefined,
    paymentCurrency: row.paymentCurrency === 'KHR' || row.paymentCurrency === 'USD' ? row.paymentCurrency : undefined,
    paymentAmount: row.paymentAmount === null ? undefined : Number(row.paymentAmount),
    paymentMethod: (row.paymentMethod as OrderPaymentMethod | null) ?? undefined,
    paidAt: row.paidAt ? new Date(row.paidAt).toISOString() : undefined,
    ...(Number(row.discountTotal ?? 0) > 0 ? {
      subtotal: Number(row.subtotal),
      discount: Number(row.discountTotal),
      ...(row.promotionCode ? { promotionCode: row.promotionCode } : {}),
    } : {}),
    createdAt: new Date(row.createdAt).toISOString(),
  }
}

/** One line of an order with its digital delivery. */
export type OrderLine = {
  id: string
  productId: string
  productName: string
  unitPrice: number
  /** Price before an automatic sale (only when higher than unitPrice). */
  listPrice?: number
  playerId?: string
  delivery: {
    status: 'Pending' | 'Delivered'
    data?: string
    deliveredAt?: string
  }
}

type OrderLineRow = RowDataPacket & {
  id: number
  productId: string
  productName: string
  unitPrice: number | string
  listPrice: number | string | null
  playerId: string | null
  deliveryStatus: string | null
  deliveryData: string | null
  deliveredAt: Date | string | null
}

export type OrderSearch = PageRequest & {
  status?: OrderStatus
  method?: OrderPaymentMethod
  q?: string
  userId?: string
  /** Inclusive YYYY-MM-DD bounds on the order date. */
  from?: string
  to?: string
}

/** A paid order line that still has to be delivered. */
export type PendingDelivery = {
  lineId: string
  orderId: string
  productId: string
  productName: string
  unitPrice: number
  playerId?: string
  draft?: string
  customerName: string
  customerEmail: string
  paymentMethod?: PaymentMethod
  paidAt?: string
}

export const orderRepository = {
  async create(order: {
    userId: number
    name: string
    email: string
    items: OrderItem[]
    /** After item sales, before the cart discount. */
    subtotal?: number
    total: number
    paymentMethod: OrderPaymentMethod
    discount?: { promotionId: string; code?: string; amount: number }
    /** False for walk-in POS sales (one shared account). */
    checkCustomerLimit?: boolean
  }): Promise<OrderSummary> {
    const pool = await getMySQLPool()
    const connection = await pool.getConnection()
    try {
      await connection.beginTransaction()
      if (order.paymentMethod === 'wallet') {
        const balance = await lockWalletBalance(connection, order.userId)
        if (balance < order.total) throw new HttpError(409, 'Wallet balance is insufficient')
      }
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO orders (userId, name, email, itemCount, orderType, subtotal, discountTotal, promotionCode, total, status, paymentMethod)
         VALUES (?, ?, ?, ?, 'purchase', ?, ?, ?, ?, 'Awaiting payment', ?)`,
        [order.userId, order.name, order.email, order.items.length, order.subtotal ?? order.total,
          order.discount?.amount ?? 0, order.discount?.code ?? null, order.total, order.paymentMethod],
      )
      if (order.discount) {
        const outcome = await promotionRepository.redeem(connection, {
          promotionId: order.discount.promotionId,
          orderId: result.insertId,
          userId: order.userId,
          amount: order.discount.amount,
          checkCustomerLimit: order.checkCustomerLimit,
        })
        if (outcome === 'used_up') throw new HttpError(409, 'This promotion has just been fully used. Remove it and try again.')
        if (outcome === 'customer_limit') throw new HttpError(409, "You've already used this code")
        if (outcome === 'gone') throw new HttpError(409, 'This promotion has ended. Remove it and try again.')
      }
      if (order.paymentMethod === 'wallet') {
        await insertWalletEntry(connection, {
          userId: order.userId,
          amount: -order.total,
          entryType: 'purchase',
          description: `Purchase order #${result.insertId}`,
          orderId: result.insertId,
          idempotencyKey: `purchase:${result.insertId}`,
        })
        await connection.execute(
          "UPDATE orders SET status = 'Paid', paidAt = NOW() WHERE id = ?",
          [result.insertId],
        )
      }
      for (const item of order.items) {
        const [itemResult] = await connection.execute<ResultSetHeader>(
          `INSERT INTO order_items (orderId, productId, productName, unitPrice, listPrice, promotionId, playerId)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [result.insertId, item.productId, item.productName, item.unitPrice, item.listPrice ?? item.unitPrice,
            item.promotionId ?? null, item.playerId ?? null],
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
      await recordOrderEvent(connection, {
        orderId: result.insertId,
        type: 'order.created',
        toStatus: 'Awaiting payment',
        paymentMethod: order.paymentMethod,
        amount: order.total,
        currency: 'USD',
        source: 'customer',
        actorUserId: order.userId,
        message: order.items.map((item) => item.productName).join(', ').slice(0, 300),
      })
      if (order.paymentMethod === 'wallet') {
        await recordOrderEvent(connection, {
          orderId: result.insertId,
          type: 'payment.paid',
          fromStatus: 'Awaiting payment',
          toStatus: 'Paid',
          paymentMethod: 'wallet',
          amount: order.total,
          currency: 'USD',
          source: 'customer',
          actorUserId: order.userId,
          message: 'Paid from wallet balance',
        })
        await inventoryRepository.consumeForOrder(connection, result.insertId, 'wallet')
      }
      await connection.commit()
      return toOrder(createdOrder)
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  },

  /**
   * Pays an existing unpaid purchase from the customer's wallet, atomically: debits the balance,
   * marks the order paid, records payment.paid and takes stock. Lock order: order row, then user
   * row (same as settleAttempt), so it cannot deadlock with a provider settling the same order.
   */
  async payWithWallet(orderId: string, userId: string): Promise<OrderSummary> {
    const numericOrderId = parseOrderId(orderId)
    const numericUserId = parseOrderId(userId)
    if (!numericOrderId || !numericUserId) throw new HttpError(404, 'Order not found')
    const connection = await (await getMySQLPool()).getConnection()
    try {
      await connection.beginTransaction()
      const [locked] = await connection.execute<OrderRow[]>(
        'SELECT * FROM orders WHERE id = ? AND userId = ? FOR UPDATE',
        [numericOrderId, numericUserId],
      )
      const current = locked[0]
      if (!current) throw new HttpError(404, 'Order not found')
      if (current.orderType === 'wallet_topup') throw new HttpError(400, 'Wallet top-ups cannot be paid from the wallet')
      if (current.status !== 'Awaiting payment') throw new HttpError(409, 'This order is not awaiting payment')
      const total = Number(current.total)
      const balance = await lockWalletBalance(connection, numericUserId)
      if (balance < total) throw new HttpError(409, 'Wallet balance is insufficient')
      await insertWalletEntry(connection, {
        userId: numericUserId,
        amount: -total,
        entryType: 'purchase',
        description: `Purchase order #${numericOrderId}`,
        orderId: numericOrderId,
        idempotencyKey: `purchase:${numericOrderId}`,
      })
      await connection.execute(
        "UPDATE orders SET status = 'Paid', paidAt = NOW(), paymentMethod = 'wallet' WHERE id = ?",
        [numericOrderId],
      )
      await recordOrderEvent(connection, {
        orderId: numericOrderId,
        type: 'payment.paid',
        fromStatus: 'Awaiting payment',
        toStatus: 'Paid',
        paymentMethod: 'wallet',
        amount: total,
        currency: 'USD',
        source: 'customer',
        actorUserId: numericUserId,
        message: 'Paid from wallet balance',
      })
      await inventoryRepository.consumeForOrder(connection, numericOrderId, 'wallet')
      const [rows] = await connection.execute<OrderRow[]>('SELECT * FROM orders WHERE id = ?', [numericOrderId])
      await connection.commit()
      return toOrder(rows[0]!)
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  },

  /**
   * Customer cancels their own unpaid order (→ Failed), which frees any coupon use it held.
   * Open payment attempts are left alone: a payment that still lands settles the order as usual.
   */
  async cancelByCustomer(orderId: string, userId: string): Promise<OrderSummary> {
    const numericOrderId = parseOrderId(orderId)
    const numericUserId = parseOrderId(userId)
    if (!numericOrderId || !numericUserId) throw new HttpError(404, 'Order not found')
    const connection = await (await getMySQLPool()).getConnection()
    try {
      await connection.beginTransaction()
      const [locked] = await connection.execute<OrderRow[]>(
        'SELECT * FROM orders WHERE id = ? AND userId = ? FOR UPDATE',
        [numericOrderId, numericUserId],
      )
      const current = locked[0]
      if (!current) throw new HttpError(404, 'Order not found')
      if (current.status !== 'Awaiting payment') throw new HttpError(409, 'Only unpaid orders can be cancelled')
      await connection.execute("UPDATE orders SET status = 'Failed' WHERE id = ?", [numericOrderId])
      await recordOrderEvent(connection, {
        orderId: numericOrderId,
        type: 'order.status_changed',
        fromStatus: 'Awaiting payment',
        toStatus: 'Failed',
        paymentMethod: (current.paymentMethod as PaymentMethod | null) ?? null,
        source: 'customer',
        actorUserId: numericUserId,
        message: 'Cancelled by customer',
      })
      const [rows] = await connection.execute<OrderRow[]>('SELECT * FROM orders WHERE id = ?', [numericOrderId])
      await connection.commit()
      return toOrder(rows[0]!)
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

  async findById(orderId: string) {
    const numericOrderId = parseOrderId(orderId)
    if (!numericOrderId) return undefined
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<OrderRow[]>(
      'SELECT * FROM orders WHERE id = ?',
      [numericOrderId],
    )
    return rows[0] ? toOrder(rows[0]) : undefined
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

  /** Changes status as an administrator: validates the transition and records who did it. */
  async updateAdminStatus(orderId: string, status: OrderStatus, actorUserId: string, note?: string) {
    const numericOrderId = parseOrderId(orderId)
    if (!numericOrderId) return undefined
    const pool = await getMySQLPool()
    const connection = await pool.getConnection()
    try {
      await connection.beginTransaction()
      const [locked] = await connection.execute<OrderRow[]>(
        'SELECT * FROM orders WHERE id = ? FOR UPDATE',
        [numericOrderId],
      )
      const current = locked[0]
      if (!current) {
        await connection.rollback()
        return undefined
      }
      assertTransition(current.status, status)
      await connection.execute(
        `UPDATE orders SET status = ?, paidAt = ${status === 'Paid' ? 'COALESCE(paidAt, NOW())' : 'paidAt'} WHERE id = ?`,
        [status, numericOrderId],
      )
      await recordOrderEvent(connection, {
        orderId: numericOrderId,
        type: 'order.status_changed',
        fromStatus: current.status,
        toStatus: status,
        paymentMethod: (current.paymentMethod as PaymentMethod | null) ?? null,
        source: 'admin',
        actorUserId,
        message: note ?? null,
      })
      // Stock follows the paid state: taken when an order becomes paid, returned if a paid order fails.
      if (status === 'Paid') {
        await inventoryRepository.consumeForOrder(connection, numericOrderId, (current.paymentMethod as PaymentMethod | null) ?? null)
      } else if (current.status === 'Paid') {
        await inventoryRepository.releaseForOrder(connection, numericOrderId, actorUserId)
      }
      const [rows] = await connection.execute<OrderRow[]>('SELECT * FROM orders WHERE id = ?', [numericOrderId])
      await connection.commit()
      return rows[0] ? toOrder(rows[0]) : undefined
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  },

  /**
   * Marks unpaid orders placed more than `hours` ago as Failed when no payment attempt is still
   * open, so they stop holding coupon uses. Recorded on the order timeline without an admin alert.
   * The customer can still retry payment (Failed → Awaiting payment). Returns the closed order IDs.
   */
  async cancelUnpaid(hours: number, limit = 100) {
    const connection = await (await getMySQLPool()).getConnection()
    try {
      await connection.beginTransaction()
      const [rows] = await connection.execute<Array<RowDataPacket & { id: number; paymentMethod: string | null }>>(
        `SELECT o.id, o.paymentMethod FROM orders o
         WHERE o.status = 'Awaiting payment' AND o.createdAt < NOW() - INTERVAL ${Math.floor(hours)} HOUR
           AND NOT EXISTS (SELECT 1 FROM payment_transactions pt WHERE pt.orderId = o.id AND pt.status = 'Pending')
         ORDER BY o.id LIMIT ${Math.floor(limit)} FOR UPDATE`,
      )
      for (const row of rows) {
        await connection.execute("UPDATE orders SET status = 'Failed' WHERE id = ? AND status = 'Awaiting payment'", [row.id])
        await orderEventRepository.insert(connection, {
          orderId: row.id,
          type: 'order.status_changed',
          fromStatus: 'Awaiting payment',
          toStatus: 'Failed',
          paymentMethod: (row.paymentMethod as PaymentMethod | null) ?? null,
          source: 'system',
          message: `Not paid within ${hours} hours; closed automatically. The customer can still retry payment.`,
        })
      }
      await connection.commit()
      return rows.map((row) => String(row.id))
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  },

  /** Filtered, paginated order list for the admin panel (newest first). */
  async search(filter: OrderSearch): Promise<Paged<OrderSummary>> {
    const conditions: string[] = []
    const values: (string | number)[] = []
    if (filter.status) {
      conditions.push('status = ?')
      values.push(filter.status)
    }
    if (filter.method) {
      conditions.push("COALESCE(paymentMethod, 'khqr') = ?")
      values.push(filter.method)
    }
    if (filter.userId) {
      conditions.push('userId = ?')
      values.push(Number(filter.userId))
    }
    if (filter.from) {
      conditions.push('createdAt >= ?')
      values.push(filter.from)
    }
    if (filter.to) {
      conditions.push('createdAt < DATE_ADD(?, INTERVAL 1 DAY)')
      values.push(filter.to)
    }
    if (filter.q) {
      const orderNumber = filter.q.replace(/^#/, '')
      conditions.push(`(name LIKE ? OR email LIKE ?${/^\d+$/.test(orderNumber) ? ' OR id = ?' : ''})`)
      values.push(`%${filter.q}%`, `%${filter.q}%`)
      if (/^\d+$/.test(orderNumber)) values.push(Number(orderNumber))
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const { limit, offset } = pageWindow(filter)
    const pool = await getMySQLPool()
    const [rows] = await pool.query<OrderRow[]>(
      `SELECT * FROM orders ${where} ${orderBy(filter.sort, { createdAt: 'createdAt', total: 'total', id: 'id', status: 'status', name: 'name' }, 'createdAt DESC, id DESC', 'id DESC')} LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    )
    const [count] = await pool.query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM orders ${where}`,
      values,
    )
    return { items: rows.map(toOrder), total: Number(count[0]?.total ?? 0), page: filter.page, pageSize: filter.pageSize }
  },

  /** Line items of an order with their delivery status. */
  async lines(orderId: string): Promise<OrderLine[]> {
    const numericOrderId = parseOrderId(orderId)
    if (!numericOrderId) return []
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<OrderLineRow[]>(
      `SELECT oi.id, oi.productId, oi.productName, oi.unitPrice, oi.listPrice, oi.playerId,
              d.status AS deliveryStatus, d.deliveryData, d.deliveredAt
       FROM order_items oi
       LEFT JOIN digital_deliveries d ON d.orderItemId = oi.id
       WHERE oi.orderId = ?
       ORDER BY oi.id`,
      [numericOrderId],
    )
    return rows.map((row) => ({
      id: String(row.id),
      productId: row.productId,
      productName: row.productName,
      unitPrice: Number(row.unitPrice),
      ...(row.listPrice != null && Number(row.listPrice) > Number(row.unitPrice) ? { listPrice: Number(row.listPrice) } : {}),
      ...(row.playerId ? { playerId: row.playerId } : {}),
      delivery: {
        status: row.deliveryStatus === 'Delivered' ? 'Delivered' : 'Pending',
        ...(row.deliveryData ? { data: row.deliveryData } : {}),
        ...(row.deliveredAt ? { deliveredAt: iso(row.deliveredAt) } : {}),
      },
    }))
  },

  /**
   * Saves the delivery (code, key, link or note) of one line of a paid order and records an
   * `order.delivered` event. Setting status back to Pending clears the delivered time.
   */
  async deliverLine(
    orderId: string,
    lineId: string,
    delivery: { status: 'Pending' | 'Delivered'; data?: string },
    actorUserId: string,
  ) {
    const numericOrderId = parseOrderId(orderId)
    const numericLineId = parseOrderId(lineId)
    if (!numericOrderId || !numericLineId) return 'not_found' as const
    const pool = await getMySQLPool()
    const connection = await pool.getConnection()
    try {
      await connection.beginTransaction()
      const [rows] = await connection.execute<(RowDataPacket & { status: string; productName: string; paymentMethod: string | null })[]>(
        `SELECT o.status, oi.productName, o.paymentMethod
         FROM order_items oi JOIN orders o ON o.id = oi.orderId
         WHERE oi.id = ? AND oi.orderId = ? FOR UPDATE`,
        [numericLineId, numericOrderId],
      )
      const line = rows[0]
      if (!line) {
        await connection.rollback()
        return 'not_found' as const
      }
      if (line.status !== 'Paid' && delivery.status === 'Delivered') {
        await connection.rollback()
        return 'not_paid' as const
      }
      const delivered = delivery.status === 'Delivered'
      await connection.execute(
        `INSERT INTO digital_deliveries (orderItemId, status, deliveryData, deliveredAt, deliveredBy)
         VALUES (?, ?, ?, ${delivered ? 'NOW()' : 'NULL'}, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), deliveryData = VALUES(deliveryData),
           deliveredAt = ${delivered ? 'COALESCE(deliveredAt, NOW())' : 'NULL'}, deliveredBy = VALUES(deliveredBy)`,
        [numericLineId, delivery.status, delivery.data ?? null, Number(actorUserId)],
      )
      await recordOrderEvent(connection, {
        orderId: numericOrderId,
        type: delivered ? 'order.delivered' : 'order.delivery_reset',
        paymentMethod: (line.paymentMethod as PaymentMethod | null) ?? null,
        source: 'admin',
        actorUserId,
        message: line.productName,
        metadata: { lineId: numericLineId },
      })
      await connection.commit()
      return 'ok' as const
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  },

  /** Paid order lines not yet delivered, oldest payment first (the fulfillment queue). */
  async pendingDeliveries(filter: PageRequest & { q?: string; productId?: string }): Promise<Paged<PendingDelivery>> {
    const conditions = ["o.status = 'Paid'", "COALESCE(d.status, 'Pending') <> 'Delivered'"]
    const values: (string | number)[] = []
    if (filter.productId) {
      conditions.push('oi.productId = ?')
      values.push(filter.productId)
    }
    if (filter.q) {
      const orderNumber = filter.q.replace(/^#/, '')
      if (/^\d+$/.test(orderNumber)) {
        conditions.push('o.id = ?')
        values.push(Number(orderNumber))
      } else {
        conditions.push('(o.email LIKE ? OR o.name LIKE ? OR oi.productName LIKE ? OR oi.playerId = ?)')
        values.push(`%${filter.q}%`, `%${filter.q}%`, `%${filter.q}%`, filter.q)
      }
    }
    const from = `FROM order_items oi
      JOIN orders o ON o.id = oi.orderId
      LEFT JOIN digital_deliveries d ON d.orderItemId = oi.id
      WHERE ${conditions.join(' AND ')}`
    const { limit, offset } = pageWindow(filter)
    const pool = await getMySQLPool()
    const [rows] = await pool.query<(RowDataPacket & {
      lineId: number; orderId: number; productId: string; productName: string; unitPrice: number | string
      playerId: string | null; draft: string | null; customerName: string; customerEmail: string
      paymentMethod: string | null; paidAt: Date | string | null
    })[]>(
      `SELECT oi.id AS lineId, o.id AS orderId, oi.productId, oi.productName, oi.unitPrice, oi.playerId,
              d.deliveryData AS draft, o.name AS customerName, o.email AS customerEmail, o.paymentMethod, o.paidAt
       ${from} ORDER BY COALESCE(o.paidAt, o.createdAt), oi.id LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    )
    const [count] = await pool.query<(RowDataPacket & { total: number })[]>(`SELECT COUNT(*) AS total ${from}`, values)
    return {
      items: rows.map((row) => ({
        lineId: String(row.lineId),
        orderId: String(row.orderId),
        productId: row.productId,
        productName: row.productName,
        unitPrice: Number(row.unitPrice),
        ...(row.playerId ? { playerId: row.playerId } : {}),
        ...(row.draft ? { draft: row.draft } : {}),
        customerName: row.customerName,
        customerEmail: row.customerEmail,
        paymentMethod: (row.paymentMethod as PaymentMethod | null) ?? undefined,
        paidAt: iso(row.paidAt),
      })),
      total: Number(count[0]?.total ?? 0),
      page: filter.page,
      pageSize: filter.pageSize,
    }
  },
}
