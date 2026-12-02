import type { RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { iso, orderBy, pageWindow, type PageRequest, type Paged } from '../utils/validation.js'

/** A payment attempt as shown in the admin panel (read-only view of payment_transactions). */
export type Transaction = {
  id: string
  orderId: string
  provider: string
  method: string
  amount: number
  currency: string
  exchangeRate?: number
  status: string
  reference?: string
  providerRef?: string
  providerTxnId?: string
  fromAccountId?: string
  failureReason?: string
  expiresAt?: string
  paidAt?: string
  lastCheckedAt?: string
  createdAt: string
  customerName?: string
  customerEmail?: string
}

type TransactionRow = RowDataPacket & {
  id: number
  orderId: number
  provider: string
  method: string
  amount: number | string
  currency: string
  exchangeRate: number | string | null
  status: string
  reference: string | null
  providerRef: string | null
  providerTxnId: string | null
  bakongHash: string | null
  fromAccountId: string | null
  failureReason: string | null
  expiresAt: Date | string | null
  paidAt: Date | string | null
  lastCheckedAt: Date | string | null
  createdAt: Date | string
  customerName?: string | null
  customerEmail?: string | null
}

function toTransaction(row: TransactionRow): Transaction {
  return {
    id: String(row.id),
    orderId: String(row.orderId),
    provider: row.provider,
    method: row.method,
    amount: Number(row.amount),
    currency: row.currency,
    ...(row.exchangeRate !== null ? { exchangeRate: Number(row.exchangeRate) } : {}),
    status: row.status,
    reference: row.reference ?? undefined,
    // Stripe placeholders ("pending:<uuid>") are internal; hide them.
    providerRef: row.providerRef && !row.providerRef.startsWith('pending:') ? row.providerRef : undefined,
    providerTxnId: row.providerTxnId ?? row.bakongHash ?? undefined,
    fromAccountId: row.fromAccountId ?? undefined,
    failureReason: row.failureReason ?? undefined,
    expiresAt: iso(row.expiresAt),
    paidAt: iso(row.paidAt),
    lastCheckedAt: iso(row.lastCheckedAt),
    createdAt: iso(row.createdAt)!,
    customerName: row.customerName ?? undefined,
    customerEmail: row.customerEmail ?? undefined,
  }
}

const COLUMNS = `t.id, t.orderId, t.provider, t.method, t.amount, t.currency, t.exchangeRate, t.status, t.reference,
  t.providerRef, t.providerTxnId, t.bakongHash, t.fromAccountId, t.failureReason, t.expiresAt, t.paidAt,
  t.lastCheckedAt, t.createdAt`

export const transactionRepository = {
  async listByOrder(orderId: string): Promise<Transaction[]> {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<TransactionRow[]>(
      `SELECT ${COLUMNS} FROM payment_transactions t WHERE t.orderId = ? ORDER BY t.createdAt DESC, t.id DESC`,
      [orderId],
    )
    return rows.map(toTransaction)
  },

  async search(filter: PageRequest & { status?: string; provider?: string; q?: string }): Promise<Paged<Transaction>> {
    const conditions: string[] = []
    const values: (string | number)[] = []
    if (filter.status) {
      conditions.push('t.status = ?')
      values.push(filter.status)
    }
    if (filter.provider) {
      conditions.push('t.provider = ?')
      values.push(filter.provider)
    }
    if (filter.q) {
      const orderNumber = filter.q.replace(/^#/, '')
      if (/^\d+$/.test(orderNumber)) {
        conditions.push('t.orderId = ?')
        values.push(Number(orderNumber))
      } else {
        conditions.push('(o.email LIKE ? OR o.name LIKE ? OR t.providerTxnId = ? OR t.bakongHash = ? OR t.fromAccountId LIKE ?)')
        values.push(`%${filter.q}%`, `%${filter.q}%`, filter.q, filter.q, `%${filter.q}%`)
      }
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const { limit, offset } = pageWindow(filter)
    const pool = await getMySQLPool()
    const [rows] = await pool.query<TransactionRow[]>(
      `SELECT ${COLUMNS}, o.name AS customerName, o.email AS customerEmail
       FROM payment_transactions t JOIN orders o ON o.id = t.orderId
       ${where} ${orderBy(filter.sort, { createdAt: 't.createdAt', amount: "(CASE WHEN t.currency = 'KHR' THEN t.amount / NULLIF(t.exchangeRate, 0) ELSE t.amount END)", status: 't.status', orderId: 't.orderId' }, 't.createdAt DESC, t.id DESC', 't.id DESC')} LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    )
    const [count] = await pool.query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM payment_transactions t JOIN orders o ON o.id = t.orderId ${where}`,
      values,
    )
    return { items: rows.map(toTransaction), total: Number(count[0]?.total ?? 0), page: filter.page, pageSize: filter.pageSize }
  },
}
