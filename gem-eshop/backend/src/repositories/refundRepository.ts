import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { insertWalletEntry, lockWalletBalance } from './walletRepository.js'
import { flushOrderEvents, recordOrderEvent } from '../services/orderEvents.js'
import type { EventSource } from '../types/payments.js'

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

export const refundRepository = {
  async record(input: {
    orderId: string
    provider: string
    providerRefundId: string
    amount: number
    currency: string
    paymentIntentId?: string
    source: EventSource
  }) {
    const recorded = await inTransaction(async (connection) => {
      const [orders] = await connection.execute<Array<RowDataPacket & {
        userId: number
        orderType: string
      }>>(
        'SELECT userId, orderType FROM orders WHERE id = ? FOR UPDATE',
        [input.orderId],
      )
      const order = orders[0]
      if (!order) return false

      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT IGNORE INTO payment_refunds (orderId, provider, providerRefundId, amount, currency)
         VALUES (?, ?, ?, ?, ?)`,
        [input.orderId, input.provider, input.providerRefundId, input.amount, input.currency.toUpperCase()],
      )
      if (result.affectedRows === 0) return false

      if (order.orderType === 'wallet_topup' && input.currency.toUpperCase() === 'USD') {
        await lockWalletBalance(connection, order.userId)
        await insertWalletEntry(connection, {
          userId: order.userId,
          amount: -input.amount,
          entryType: 'refund',
          description: `Refund of wallet top-up order #${input.orderId}`,
          orderId: input.orderId,
          idempotencyKey: `refund:${input.provider}:${input.providerRefundId}`,
        })
      }

      await recordOrderEvent(connection, {
        orderId: input.orderId,
        type: 'payment.refunded',
        paymentMethod: 'card',
        amount: input.amount,
        currency: input.currency.toUpperCase(),
        source: input.source,
        message: 'Refund recorded by Stripe',
        metadata: {
          providerRefundId: input.providerRefundId,
          ...(input.paymentIntentId ? { transactionId: input.paymentIntentId } : {}),
        },
      })
      return true
    })
    if (recorded) flushOrderEvents()
    return recorded
  },
}
