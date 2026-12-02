import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'

export const webhookRepository = {
  /**
   * Records an incoming webhook. Returns false when this provider event was already processed,
   * so provider retries are acknowledged without being applied twice. Failed events can be retried.
   */
  async begin(provider: string, eventId: string, type: string) {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT IGNORE INTO webhook_events (provider, eventId, type) VALUES (?, ?, ?)',
      [provider, eventId, type],
    )
    if (result.affectedRows === 1) return true
    const [rows] = await pool.execute<Array<RowDataPacket & { status: string }>>(
      'SELECT status FROM webhook_events WHERE provider = ? AND eventId = ?',
      [provider, eventId],
    )
    return rows[0]?.status !== 'Processed'
  },

  async finish(provider: string, eventId: string, error?: string) {
    const pool = await getMySQLPool()
    await pool.execute(
      'UPDATE webhook_events SET status = ?, error = ?, processedAt = NOW() WHERE provider = ? AND eventId = ?',
      [error ? 'Failed' : 'Processed', error?.slice(0, 500) ?? null, provider, eventId],
    )
  },
}
