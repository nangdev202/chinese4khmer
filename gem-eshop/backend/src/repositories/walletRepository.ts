import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { HttpError } from '../errors/httpError.js'
import type { PaymentMethod } from '../types/payments.js'
import { iso } from '../utils/validation.js'
import { recordOrderEvent } from '../services/orderEvents.js'

export type WalletEntry = {
  id: string
  amount: number
  entryType: string
  description: string
  orderId?: string
  actorUserId?: string
  createdAt: string
}

export type WalletAccount = {
  balance: number
  currency: 'USD'
  entries: WalletEntry[]
}

type WalletEntryRow = RowDataPacket & {
  id: number
  amount: number | string
  entryType: string
  description: string
  orderId: number | null
  actorUserId: number | null
  createdAt: Date | string
}

function toEntry(row: WalletEntryRow): WalletEntry {
  return {
    id: String(row.id),
    amount: Number(row.amount),
    entryType: row.entryType,
    description: row.description,
    orderId: row.orderId === null ? undefined : String(row.orderId),
    actorUserId: row.actorUserId === null ? undefined : String(row.actorUserId),
    createdAt: iso(row.createdAt)!,
  }
}

/** Locks the owning user row so concurrent credits/debits cannot overspend the same wallet. */
export async function lockWalletBalance(connection: PoolConnection, userId: string | number) {
  const [users] = await connection.execute<(RowDataPacket & { id: number })[]>(
    'SELECT id FROM users WHERE id = ? FOR UPDATE',
    [userId],
  )
  if (!users[0]) throw new HttpError(404, 'Customer not found')
  const [rows] = await connection.execute<(RowDataPacket & { balance: number | string })[]>(
    'SELECT COALESCE(SUM(amount), 0) AS balance FROM wallet_ledger WHERE userId = ?',
    [userId],
  )
  return Number(rows[0]?.balance ?? 0)
}

/** Adds one idempotent wallet movement inside the caller's transaction. */
export async function insertWalletEntry(
  connection: PoolConnection,
  entry: {
    userId: string | number
    amount: number
    entryType: 'adjustment' | 'topup' | 'purchase' | 'refund'
    description: string
    orderId?: string | number
    actorUserId?: string | number
    idempotencyKey: string
  },
) {
  const [existing] = await connection.execute<(RowDataPacket & { id: number })[]>(
    'SELECT id FROM wallet_ledger WHERE idempotencyKey = ? FOR UPDATE',
    [entry.idempotencyKey],
  )
  if (existing[0]) return false
  await connection.execute<ResultSetHeader>(
    `INSERT INTO wallet_ledger
       (userId, amount, entryType, description, orderId, actorUserId, idempotencyKey)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.userId,
      entry.amount,
      entry.entryType,
      entry.description.slice(0, 255),
      entry.orderId ?? null,
      entry.actorUserId ?? null,
      entry.idempotencyKey,
    ],
  )
  return true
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

export const walletRepository = {
  async account(userId: string): Promise<WalletAccount> {
    const pool = await getMySQLPool()
    const [[balance], [entries]] = await Promise.all([
      pool.execute<(RowDataPacket & { balance: number | string })[]>(
        'SELECT COALESCE(SUM(amount), 0) AS balance FROM wallet_ledger WHERE userId = ?',
        [userId],
      ),
      pool.execute<WalletEntryRow[]>(
        `SELECT id, amount, entryType, description, orderId, actorUserId, createdAt
         FROM wallet_ledger WHERE userId = ? ORDER BY createdAt DESC, id DESC LIMIT 50`,
        [userId],
      ),
    ])
    return { balance: Number(balance[0]?.balance ?? 0), currency: 'USD', entries: entries.map(toEntry) }
  },

  async adjust(userId: string, actorUserId: string, amount: number, description: string, requestId: string) {
    await inTransaction(async (connection) => {
      const balance = await lockWalletBalance(connection, userId)
      const idempotencyKey = `admin-adjustment:${actorUserId}:${requestId}`
      const [existing] = await connection.execute<(RowDataPacket & { id: number })[]>(
        'SELECT id FROM wallet_ledger WHERE idempotencyKey = ? FOR UPDATE',
        [idempotencyKey],
      )
      if (existing[0]) return
      if (balance + amount < 0) throw new HttpError(409, 'Adjustment would make the wallet balance negative')
      await insertWalletEntry(connection, {
        userId,
        amount,
        entryType: 'adjustment',
        description,
        actorUserId,
        idempotencyKey,
      })
    })
    return this.account(userId)
  },

  async createTopup(userId: string, amount: number, method: Exclude<PaymentMethod, 'wallet'>) {
    return inTransaction(async (connection) => {
      const [users] = await connection.execute<(RowDataPacket & { id: number; name: string; email: string; status: string })[]>(
        'SELECT id, name, email, status FROM users WHERE id = ? FOR UPDATE',
        [userId],
      )
      const user = users[0]
      if (!user) throw new HttpError(404, 'Customer not found')
      if (user.status === 'suspended') throw new HttpError(403, 'This account is suspended')
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO orders (userId, name, email, itemCount, orderType, total, status, paymentMethod)
         VALUES (?, ?, ?, 0, 'wallet_topup', ?, 'Awaiting payment', ?)`,
        [user.id, user.name, user.email, amount, method],
      )
      await recordOrderEvent(connection, {
        orderId: result.insertId,
        type: 'order.created',
        toStatus: 'Awaiting payment',
        paymentMethod: method,
        amount,
        currency: 'USD',
        source: 'customer',
        actorUserId: user.id,
        message: 'Wallet top-up',
      })
      return String(result.insertId)
    })
  },
}
