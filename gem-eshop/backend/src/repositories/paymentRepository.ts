import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { HttpError } from '../errors/httpError.js'
import { recordOrderEvent } from '../services/orderEvents.js'
import { inventoryRepository } from './inventoryRepository.js'
import { insertWalletEntry, lockWalletBalance } from './walletRepository.js'
import type { EventSource, PaymentMethod, PaymentProvider } from '../types/payments.js'

/**
 * One payment attempt per QR / Checkout session / Telegram invoice (table payment_transactions).
 * An order can have many attempts; the first one confirmed by its provider settles the order.
 */
export type PaymentAttempt = {
  id: number
  orderId: string
  provider: PaymentProvider
  method: PaymentMethod
  md5: string | null
  providerRef: string | null
  amount: number
  currency: string
  status: string
  expiresAt: Date | null
  lastCheckedAt: Date | null
}

type AttemptRow = RowDataPacket & {
  id: number
  orderId: number
  provider: string
  method: string
  md5: string | null
  providerRef: string | null
  amount: number | string
  currency: string
  status: string
  expiresAt: Date | string | null
  lastCheckedAt: Date | string | null
}

const ATTEMPT_COLUMNS = 'id, orderId, provider, method, md5, providerRef, amount, currency, status, expiresAt, lastCheckedAt'

function toAttempt(row: AttemptRow): PaymentAttempt {
  return {
    id: row.id,
    orderId: String(row.orderId),
    provider: row.provider as PaymentProvider,
    method: row.method as PaymentMethod,
    md5: row.md5,
    providerRef: row.providerRef,
    amount: Number(row.amount),
    currency: row.currency,
    status: row.status,
    expiresAt: row.expiresAt ? new Date(row.expiresAt) : null,
    lastCheckedAt: row.lastCheckedAt ? new Date(row.lastCheckedAt) : null,
  }
}

async function inTransaction<T>(work: (connection: PoolConnection) => Promise<T>) {
  const pool = await getMySQLPool()
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const result = await work(connection)
    await connection.commit()
    return result
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

async function lockOrderStatus(connection: PoolConnection, orderId: string | number) {
  const [orders] = await connection.execute<Array<RowDataPacket & { status: string }>>(
    'SELECT status FROM orders WHERE id = ? FOR UPDATE',
    [orderId],
  )
  return orders[0]?.status
}

async function lockOrder(connection: PoolConnection, orderId: string | number) {
  const [orders] = await connection.execute<Array<RowDataPacket & {
    status: string
    userId: number
    orderType: string
    total: number | string
  }>>(
    'SELECT status, userId, orderType, total FROM orders WHERE id = ? FOR UPDATE',
    [orderId],
  )
  return orders[0]
}

export const paymentRepository = {
  /** Stores a freshly generated KHQR as the order's current Bakong attempt. */
  async saveKhqrAttempt(payment: {
    orderId: string
    amount: number
    currency: 'USD' | 'KHR'
    exchangeRate?: number
    reference: string
    qrPayload: string
    md5: string
    deeplink?: string
    expiresAt: Date
  }) {
    return inTransaction(async (connection) => {
      if (await lockOrderStatus(connection, payment.orderId) !== 'Awaiting payment') return false
      await connection.execute(
        `UPDATE orders
         SET paymentMethod = 'khqr', paymentReference = ?, paymentQr = ?, paymentMd5 = ?, paymentDeeplink = ?,
             paymentExpiresAt = ?, paymentCurrency = ?, paymentAmount = ?
         WHERE id = ?`,
        [
          payment.reference,
          payment.qrPayload,
          payment.md5,
          payment.deeplink ?? null,
          payment.expiresAt,
          payment.currency,
          payment.amount,
          payment.orderId,
        ],
      )
      await connection.execute<ResultSetHeader>(
        `INSERT INTO payment_transactions
         (orderId, provider, method, amount, currency, exchangeRate, reference, qrPayload, md5, deeplink, expiresAt, status)
         VALUES (?, 'Bakong', 'khqr', ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
        [
          payment.orderId,
          payment.amount,
          payment.currency,
          payment.exchangeRate ?? null,
          payment.reference,
          payment.qrPayload,
          payment.md5,
          payment.deeplink ?? null,
          payment.expiresAt,
        ],
      )
      return true
    })
  },

  /**
   * A still-payable KHQR of this order in `currency` (newest first, at least `minLeftMs` left), made
   * the order's current QR again. Lets a customer switch USD ⇄ KHR without issuing (and then having
   * to check) a new QR each time. Returns undefined when there is none.
   */
  async reuseKhqrAttempt(orderId: string, currency: 'USD' | 'KHR', minLeftMs: number) {
    return inTransaction(async (connection) => {
      if (await lockOrderStatus(connection, orderId) !== 'Awaiting payment') return undefined
      const [rows] = await connection.execute<Array<RowDataPacket & {
        reference: string | null
        qrPayload: string
        md5: string
        deeplink: string | null
        expiresAt: Date | string
        amount: number | string
        exchangeRate: number | string | null
      }>>(
        `SELECT reference, qrPayload, md5, deeplink, expiresAt, amount, exchangeRate FROM payment_transactions
         WHERE orderId = ? AND provider = 'Bakong' AND status = 'Pending' AND currency = ?
           AND qrPayload IS NOT NULL AND md5 IS NOT NULL AND expiresAt > ?
         ORDER BY id DESC LIMIT 1`,
        [orderId, currency, new Date(Date.now() + minLeftMs)],
      )
      const found = rows[0]
      if (!found) return undefined
      await connection.execute(
        `UPDATE orders
         SET paymentMethod = 'khqr', paymentReference = ?, paymentQr = ?, paymentMd5 = ?, paymentDeeplink = ?,
             paymentExpiresAt = ?, paymentCurrency = ?, paymentAmount = ?
         WHERE id = ?`,
        [found.reference ?? orderId, found.qrPayload, found.md5, found.deeplink, found.expiresAt, currency, found.amount, orderId],
      )
      return {
        qr: found.qrPayload,
        reference: found.reference ?? orderId,
        deeplink: found.deeplink ?? undefined,
        expiresAt: new Date(found.expiresAt).toISOString(),
        amount: Number(found.amount),
        exchangeRate: found.exchangeRate === null ? undefined : Number(found.exchangeRate),
      }
    })
  },

  /**
   * Creates a pending attempt for a hosted payment (Stripe Checkout session, Telegram invoice)
   * and makes that method the order's current one. Returns the attempt ID, or null if the order
   * is no longer awaiting payment.
   */
  async createAttempt(attempt: {
    orderId: string
    method: Exclude<PaymentMethod, 'khqr'>
    provider: Exclude<PaymentProvider, 'Bakong'>
    amount: number
    currency: string
    providerRef: string
    expiresAt: Date
  }) {
    return inTransaction(async (connection) => {
      if (await lockOrderStatus(connection, attempt.orderId) !== 'Awaiting payment') return null
      await connection.execute(
        'UPDATE orders SET paymentMethod = ?, paymentReference = ?, paymentExpiresAt = ? WHERE id = ?',
        [attempt.method, attempt.orderId, attempt.expiresAt, attempt.orderId],
      )
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO payment_transactions
         (orderId, provider, method, amount, currency, reference, providerRef, expiresAt, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
        [
          attempt.orderId,
          attempt.provider,
          attempt.method,
          attempt.amount,
          attempt.currency,
          attempt.orderId,
          attempt.providerRef,
          attempt.expiresAt,
        ],
      )
      return result.insertId
    })
  },

  /** Replaces a placeholder providerRef once the provider has issued its own ID (e.g. Stripe session ID). */
  async setProviderRef(attemptId: number, providerRef: string) {
    const pool = await getMySQLPool()
    await pool.execute('UPDATE payment_transactions SET providerRef = ? WHERE id = ?', [providerRef, attemptId])
  },

  async findAttempt(attemptId: number) {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<AttemptRow[]>(
      `SELECT ${ATTEMPT_COLUMNS} FROM payment_transactions WHERE id = ?`,
      [attemptId],
    )
    return rows[0] ? toAttempt(rows[0]) : undefined
  },

  async findAttemptByRef(provider: PaymentProvider, providerRef: string) {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<AttemptRow[]>(
      `SELECT ${ATTEMPT_COLUMNS} FROM payment_transactions WHERE provider = ? AND providerRef = ?`,
      [provider, providerRef],
    )
    return rows[0] ? toAttempt(rows[0]) : undefined
  },

  async findAttemptByTxn(provider: PaymentProvider, providerTxnId: string) {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<AttemptRow[]>(
      `SELECT ${ATTEMPT_COLUMNS} FROM payment_transactions WHERE provider = ? AND providerTxnId = ?`,
      [provider, providerTxnId],
    )
    return rows[0] ? toAttempt(rows[0]) : undefined
  },

  /**
   * Pending attempts of an order that the server can verify by asking the provider (Bakong, Stripe),
   * expiring no earlier than `cutoff`, newest first. Telegram attempts are confirmed by bot updates.
   */
  async listOpenAttempts(orderId: string, cutoff: Date): Promise<PaymentAttempt[]> {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<AttemptRow[]>(
      `SELECT ${ATTEMPT_COLUMNS} FROM payment_transactions
       WHERE orderId = ? AND status = 'Pending' AND expiresAt >= ?
         AND ((provider = 'Bakong' AND md5 IS NOT NULL) OR (provider = 'Stripe' AND providerRef IS NOT NULL))
       ORDER BY id DESC LIMIT 10`,
      [orderId, cutoff],
    )
    return rows.map(toAttempt)
  },

  /**
   * Pending KHQR attempts of unpaid orders that Bakong can still be asked about, newest first.
   * One batched Bakong request covers all of them.
   */
  async listOpenBakongAttempts(cutoff: Date, limit: number): Promise<PaymentAttempt[]> {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<AttemptRow[]>(
      `SELECT ${ATTEMPT_COLUMNS.split(', ').map((column) => `pt.${column}`).join(', ')}
       FROM payment_transactions pt
       JOIN orders o ON o.id = pt.orderId
       WHERE pt.provider = 'Bakong' AND pt.status = 'Pending' AND pt.md5 IS NOT NULL
         AND pt.expiresAt >= ? AND o.status = 'Awaiting payment'
       ORDER BY pt.expiresAt DESC LIMIT ?`,
      [cutoff, limit],
    )
    return rows.map(toAttempt)
  },

  /** Records that Bakong was asked about these attempts (written from the app clock). */
  async touchAttempts(attemptIds: number[], at = new Date()) {
    if (attemptIds.length === 0) return
    const pool = await getMySQLPool()
    await pool.query('UPDATE payment_transactions SET lastCheckedAt = ? WHERE id IN (?)', [at, attemptIds])
  },

  /** Unpaid orders with at least one attempt worth re-checking with its provider. */
  async listOrdersWithOpenAttempts(cutoff: Date, limit: number): Promise<string[]> {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<Array<RowDataPacket & { orderId: number }>>(
      `SELECT DISTINCT pt.orderId FROM payment_transactions pt
       JOIN orders o ON o.id = pt.orderId
       WHERE pt.status = 'Pending' AND pt.expiresAt >= ? AND o.status = 'Awaiting payment'
         AND ((pt.provider = 'Bakong' AND pt.md5 IS NOT NULL) OR (pt.provider = 'Stripe' AND pt.providerRef IS NOT NULL))
       ORDER BY pt.orderId LIMIT ?`,
      [cutoff, limit],
    )
    return rows.map((row) => String(row.orderId))
  },

  /** Closes attempts that expired before `cutoff` unpaid, recording a payment.expired event for each. */
  async expireStaleAttempts(cutoff: Date) {
    return inTransaction(async (connection) => {
      // Attempts from before expiry times were stored can never be checked or expire: close them a
      // day on, quietly (no event or alert for these legacy rows).
      await connection.execute(
        `UPDATE payment_transactions SET status = 'Expired'
         WHERE status = 'Pending' AND expiresAt IS NULL AND createdAt < NOW() - INTERVAL 1 DAY`,
      )
      const [rows] = await connection.execute<AttemptRow[]>(
        `SELECT ${ATTEMPT_COLUMNS} FROM payment_transactions
         WHERE status = 'Pending' AND expiresAt < ? ORDER BY id LIMIT 200 FOR UPDATE`,
        [cutoff],
      )
      for (const attempt of rows.map(toAttempt)) {
        await connection.execute("UPDATE payment_transactions SET status = 'Expired' WHERE id = ?", [attempt.id])
        await recordOrderEvent(connection, {
          orderId: attempt.orderId,
          type: 'payment.expired',
          paymentMethod: attempt.method,
          amount: attempt.amount,
          currency: attempt.currency,
          source: 'reconciler',
          metadata: { attemptId: attempt.id },
        })
      }
      return rows.length
    })
  },

  async touchAttempt(attemptId: number) {
    const pool = await getMySQLPool()
    await pool.execute('UPDATE payment_transactions SET lastCheckedAt = NOW() WHERE id = ?', [attemptId])
  },

  /** Marks a pending attempt failed (the order stays payable by other attempts) and records why. */
  async markAttemptFailed(
    attemptId: number,
    reason: string,
    source: EventSource,
    type: 'payment.failed' | 'payment.mismatch' = 'payment.failed',
    metadata: Record<string, unknown> = {},
  ) {
    return inTransaction(async (connection) => {
      const [rows] = await connection.execute<AttemptRow[]>(
        `SELECT ${ATTEMPT_COLUMNS} FROM payment_transactions WHERE id = ? AND status = 'Pending' FOR UPDATE`,
        [attemptId],
      )
      const attempt = rows[0] ? toAttempt(rows[0]) : undefined
      if (!attempt) return false
      await connection.execute(
        `UPDATE payment_transactions SET status = 'Failed', failureReason = ?, lastCheckedAt = NOW() WHERE id = ?`,
        [reason.slice(0, 255), attemptId],
      )
      await recordOrderEvent(connection, {
        orderId: attempt.orderId,
        type,
        paymentMethod: attempt.method,
        amount: attempt.amount,
        currency: attempt.currency,
        source,
        message: reason,
        metadata: { attemptId, ...metadata },
      })
      return true
    })
  },

  /** Closes an attempt the provider reports as expired (e.g. an abandoned Stripe Checkout session). */
  async markAttemptExpired(attemptId: number) {
    const pool = await getMySQLPool()
    await pool.execute(
      "UPDATE payment_transactions SET status = 'Expired', lastCheckedAt = NOW() WHERE id = ? AND status = 'Pending'",
      [attemptId],
    )
  },

  /**
   * Settles an order from one of its attempts, atomically: marks the attempt and the order paid,
   * and records a payment.paid event (plus its alert). Idempotent: settling an already-paid order
   * returns `updated: false`. The same provider transaction can never settle two orders.
   */
  async settleAttempt(attemptId: number, transaction: {
    providerTxnId: string
    paidAt: Date
    source: EventSource
    fromAccountId?: string | null
    toAccountId?: string | null
    /** Shown in the alert, e.g. the payer's Bakong account or card brand. */
    payer?: string | null
  }) {
    try {
      return await inTransaction(async (connection) => {
        const [rows] = await connection.execute<AttemptRow[]>(
          `SELECT ${ATTEMPT_COLUMNS} FROM payment_transactions WHERE id = ?`,
          [attemptId],
        )
        const attempt = rows[0] ? toAttempt(rows[0]) : undefined
        if (!attempt) throw new HttpError(404, 'Payment attempt not found')
        const order = await lockOrder(connection, attempt.orderId)
        const currentStatus = order?.status
        if (!order) throw new HttpError(404, 'Order not found')
        if (currentStatus === 'Paid') return { updated: false, currentStatus, orderId: attempt.orderId }

        await connection.execute(
          `UPDATE payment_transactions
           SET status = 'Paid', providerTxnId = ?, bakongHash = ?, fromAccountId = ?, toAccountId = ?, paidAt = ?, lastCheckedAt = NOW()
           WHERE id = ?`,
          [
            transaction.providerTxnId,
            attempt.provider === 'Bakong' ? transaction.providerTxnId : null,
            transaction.fromAccountId ?? null,
            transaction.toAccountId ?? null,
            transaction.paidAt,
            attemptId,
          ],
        )
        await connection.execute(
          "UPDATE orders SET status = 'Paid', paidAt = ?, paymentMethod = ? WHERE id = ?",
          [transaction.paidAt, attempt.method, attempt.orderId],
        )
        if (order.orderType === 'wallet_topup') {
          await lockWalletBalance(connection, order.userId)
          await insertWalletEntry(connection, {
            userId: order.userId,
            amount: Number(order.total),
            entryType: 'topup',
            description: `Wallet top-up order #${attempt.orderId}`,
            orderId: attempt.orderId,
            idempotencyKey: `topup:${attempt.orderId}`,
          })
        }
        await recordOrderEvent(connection, {
          orderId: attempt.orderId,
          type: 'payment.paid',
          fromStatus: currentStatus,
          toStatus: 'Paid',
          paymentMethod: attempt.method,
          amount: attempt.amount,
          currency: attempt.currency,
          source: transaction.source,
          metadata: {
            attemptId,
            transactionId: transaction.providerTxnId,
            ...(transaction.payer ? { payer: transaction.payer } : {}),
          },
        })
        if (order.orderType !== 'wallet_topup') {
          await inventoryRepository.consumeForOrder(connection, Number(attempt.orderId), attempt.method)
        }
        return { updated: true, currentStatus: 'Paid', orderId: attempt.orderId }
      })
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new HttpError(409, 'This payment has already been applied to another order')
      }
      throw error
    }
  },
}
