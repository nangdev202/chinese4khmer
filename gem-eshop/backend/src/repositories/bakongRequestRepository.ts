import type { RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { iso } from '../utils/validation.js'

export type BakongRequestOutcome = 'ok' | 'error' | 'unsupported' | 'quota' | 'token'

export type BakongRequestLog = {
  id: string
  kind: string
  endpoint: string
  qrCount: number
  outcome: BakongRequestOutcome
  httpStatus?: number
  message?: string
  orderIds?: string
  createdAt: string
}

type Row = RowDataPacket & {
  id: number
  kind: string
  endpoint: string
  qrCount: number
  outcome: string
  httpStatus: number | null
  message: string | null
  orderIds: string | null
  createdAt: Date | string
}

/** Log of Bakong API requests (table bakong_api_requests). Writes never throw. */
export const bakongRequestRepository = {
  async record(entry: {
    day: string
    kind: string
    endpoint: string
    qrCount: number
    outcome: BakongRequestOutcome
    httpStatus?: number
    message?: string
    orderIds?: string[]
  }) {
    try {
      const pool = await getMySQLPool()
      await pool.execute(
        `INSERT INTO bakong_api_requests (day, kind, endpoint, qrCount, outcome, httpStatus, message, orderIds)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entry.day,
          entry.kind,
          entry.endpoint,
          entry.qrCount,
          entry.outcome,
          entry.httpStatus ?? null,
          entry.message?.slice(0, 255) ?? null,
          entry.orderIds?.length ? [...new Set(entry.orderIds)].join(',').slice(0, 255) : null,
        ],
      )
    } catch (error) {
      console.error('Bakong request log write failed:', error instanceof Error ? error.message : error)
    }
  },

  /** True if the batched lookup was refused within `days`, so it is not tried again. */
  async bulkRefusedRecently(days = 7) {
    try {
      const pool = await getMySQLPool()
      const [rows] = await pool.execute<RowDataPacket[]>(
        `SELECT id FROM bakong_api_requests
         WHERE endpoint = 'check_transaction_by_md5_list' AND outcome = 'unsupported'
           AND createdAt > NOW() - INTERVAL ${Math.floor(days)} DAY
         LIMIT 1`,
      )
      return rows.length > 0
    } catch {
      return false
    }
  },

  /** Today's requests, newest first, for the admin panel. */
  async listDay(day: string, limit = 100): Promise<BakongRequestLog[]> {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<Row[]>(
      'SELECT * FROM bakong_api_requests WHERE day = ? ORDER BY id DESC LIMIT ?',
      [day, limit],
    )
    return rows.map((row) => ({
      id: String(row.id),
      kind: row.kind,
      endpoint: row.endpoint,
      qrCount: row.qrCount,
      outcome: row.outcome as BakongRequestOutcome,
      ...(row.httpStatus === null ? {} : { httpStatus: row.httpStatus }),
      ...(row.message ? { message: row.message } : {}),
      ...(row.orderIds ? { orderIds: row.orderIds } : {}),
      createdAt: iso(row.createdAt)!,
    }))
  },
}
