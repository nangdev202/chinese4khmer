import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { HttpError } from '../errors/httpError.js'
import { env } from '../config/env.js'
import { paymentRepository } from '../repositories/paymentRepository.js'
import { orderRepository } from '../repositories/orderRepository.js'
import { userRepository } from '../repositories/userRepository.js'
import type { PaymentCurrency } from './payments/currency.js'
import { orderService } from './orderService.js'
import { khqrPayments } from './payments/khqrPayments.js'
import { paymentService } from './payments/paymentService.js'

/** Shared account that owns POS sales to customers without an account. Nobody can sign in to it. */
export const WALK_IN_EMAIL = 'walk-in@pos.local'
const WALK_IN_NAME = 'Walk-in customer'

let walkInId: number | undefined

async function walkInUserId() {
  if (walkInId) return walkInId
  const pool = await getMySQLPool()
  const [[existing]] = await pool.query<RowDataPacket[]>('SELECT id FROM users WHERE email = ?', [WALK_IN_EMAIL])
  if (existing) return (walkInId = Number(existing.id))
  // A random password nobody knows: the account exists only to own walk-in orders.
  const passwordHash = await bcrypt.hash(randomUUID() + randomUUID(), 10)
  const [result] = await pool.execute<ResultSetHeader>(
    `INSERT INTO users (name, email, passwordHash) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
    [WALK_IN_NAME, WALK_IN_EMAIL, passwordHash],
  )
  return (walkInId = result.insertId)
}

type SaleItem = { productId: string; optionId?: string; playerId?: string }

export const posService = {
  /** Price check for the register (same rules as checkout; walk-ins skip per-customer limits). */
  async quote(items: SaleItem[], code?: string, email?: string) {
    const account = email ? await userRepository.findByEmailAddress(email.toLowerCase()) : undefined
    return orderService.quote(items, code, account?.id)
  },

  /**
   * Rings up a counter sale. Cash sales are paid immediately (stock is taken, delivery queued);
   * KHQR sales wait for the customer to scan the code shown on the register.
   */
  async sell(sale: {
    staffUserId: string
    name?: string
    email?: string
    items: SaleItem[]
    paymentMethod: 'cash' | 'khqr'
    promotionCode?: string
    cashReceived?: number
  }) {
    const email = sale.email?.trim().toLowerCase() || undefined
    const account = email ? await userRepository.findByEmailAddress(email) : undefined
    const userId = account ? account.id : String(await walkInUserId())
    const name = sale.name?.trim() || account?.name || WALK_IN_NAME

    if (sale.paymentMethod === 'cash' && sale.cashReceived !== undefined) {
      const priced = await orderService.quote(sale.items, sale.promotionCode, account?.id)
      if (sale.cashReceived + 1e-9 < priced.total) {
        throw new HttpError(400, `Cash received is less than the total ($${priced.total.toFixed(2)})`)
      }
    }

    const order = await orderService.create(
      userId, name, email ?? '', sale.items, sale.paymentMethod, sale.promotionCode,
      { counter: true, ...(account ? {} : { customerLimit: false }) },
    )
    if (sale.paymentMethod === 'khqr') return { order }

    const change = sale.cashReceived !== undefined ? Math.round((sale.cashReceived - order.total) * 100) / 100 : undefined
    const note = sale.cashReceived !== undefined
      ? `Cash at counter · received $${sale.cashReceived.toFixed(2)}, change $${(change ?? 0).toFixed(2)}`
      : 'Cash at counter'
    try {
      const paid = await orderService.setAdminStatus(order.id, 'Paid', sale.staffUserId, note)
      return { order: paid, ...(change !== undefined ? { cashReceived: sale.cashReceived, change } : {}) }
    } catch (error) {
      // Don't leave an unpaid cash order behind (e.g. a code ran out of stock at the last moment).
      await orderService.setAdminStatus(order.id, 'Failed', sale.staffUserId, 'Counter sale could not be completed').catch(() => undefined)
      throw error
    }
  },

  /** KHQR for a counter order, shown on the register for the customer to scan. */
  async khqr(orderId: string, currency: PaymentCurrency) {
    const order = await orderRepository.findById(orderId)
    if (!order) throw new HttpError(404, 'Order not found')
    if (order.status !== 'Awaiting payment') throw new HttpError(409, 'This order is not awaiting payment')
    // Same QR again if one in this currency is still payable (every open QR costs Bakong checks).
    const reusable = await paymentRepository.reuseKhqrAttempt(orderId, currency, 60_000)
    if (reusable) return { ...reusable, merchantName: env.BAKONG_MERCHANT_NAME, currency }
    return khqrPayments.generate(orderId, order.total, currency)
  },

  /** Counter QR status. `now`: the cashier pressed "Check now", so Bakong is asked right away. */
  async check(orderId: string, now = false) {
    return paymentService.syncOrder(orderId, 'reconciler', { watch: true, ...(now ? { check: 'staff' } : {}) })
  },
}
