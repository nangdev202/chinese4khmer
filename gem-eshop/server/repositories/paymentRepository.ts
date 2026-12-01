import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../db.js'

export const paymentRepository = {
  async saveAttempt(payment: {
    orderId: string
    amount: number
    currency: string
    reference: string | null
    qrPayload: string
    expiresAt: Date
  }) {
    const pool = await getMySQLPool()
    const connection = await pool.getConnection()
    try {
      await connection.beginTransaction()
      const [orders] = await connection.execute<Array<RowDataPacket & { status: string }>>(
        'SELECT status FROM orders WHERE id = ? FOR UPDATE',
        [payment.orderId],
      )
      if (orders[0]?.status !== 'Awaiting payment') {
        await connection.rollback()
        return false
      }
      await connection.execute(
        'UPDATE orders SET paymentReference = ?, paymentQr = ?, paymentExpiresAt = ? WHERE id = ?',
        [payment.reference, payment.qrPayload, payment.expiresAt, payment.orderId],
      )
      await connection.execute<ResultSetHeader>(
        `INSERT INTO payment_transactions
         (orderId, provider, amount, currency, reference, qrPayload, status)
         VALUES (?, 'Bakong', ?, ?, ?, ?, 'Pending')`,
        [
          payment.orderId,
          payment.amount,
          payment.currency,
          payment.reference,
          payment.qrPayload,
        ],
      )
      await connection.commit()
      return true
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  },

  async updateOrderAndLatestStatus(orderId: string, status: 'Paid' | 'Failed') {
    const pool = await getMySQLPool()
    const connection = await pool.getConnection()
    try {
      await connection.beginTransaction()
      const [orders] = await connection.execute<Array<RowDataPacket & { status: string }>>(
        'SELECT status FROM orders WHERE id = ? FOR UPDATE',
        [orderId],
      )
      const currentStatus = orders[0]?.status
      if (currentStatus !== 'Awaiting payment') {
        await connection.commit()
        return { updated: false, currentStatus }
      }

      await connection.execute(
        'UPDATE orders SET status = ? WHERE id = ?',
        [status, orderId],
      )
      const [payments] = await connection.execute<Array<RowDataPacket & { id: number }>>(
        'SELECT id FROM payment_transactions WHERE orderId = ? ORDER BY id DESC LIMIT 1 FOR UPDATE',
        [orderId],
      )
      if (payments[0]) {
        await connection.execute(
          'UPDATE payment_transactions SET status = ? WHERE id = ?',
          [status, payments[0].id],
        )
      }
      await connection.commit()
      return { updated: true, currentStatus: status }
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  },
}
