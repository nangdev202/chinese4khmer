import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../db.js'

export const paymentRepository = {
  async createAttempt(payment: {
    orderId: string
    amount: number
    currency: string
    reference: string | null
    qrPayload: string
  }) {
    const pool = await getMySQLPool()
    await pool.execute<ResultSetHeader>(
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
  },

  async updateLatestStatus(orderId: string, status: 'Paid' | 'Failed') {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<Array<RowDataPacket & { id: number }>>(
      'SELECT id FROM payment_transactions WHERE orderId = ? ORDER BY id DESC LIMIT 1',
      [orderId],
    )
    const paymentId = rows[0]?.id
    if (paymentId === undefined) return
    await pool.execute(
      'UPDATE payment_transactions SET status = ? WHERE id = ?',
      [status, paymentId],
    )
  },
}
