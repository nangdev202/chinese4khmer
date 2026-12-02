import { createHash } from 'node:crypto'
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { env } from '../config/env.js'
import { getMySQLPool } from '../database/pool.js'
import { HttpError } from '../errors/httpError.js'
import { recordOrderEvent } from '../services/orderEvents.js'
import { alertEnabled } from '../services/notifications/alertMessages.js'
import { escapeHtml } from '../services/notifications/telegramBot.js'
import type { PaymentMethod } from '../types/payments.js'
import { iso, orderBy, pageWindow, type PageRequest, type Paged } from '../utils/validation.js'
import { notificationRepository } from './notificationRepository.js'

export type StockMode = 'unlimited' | 'count' | 'codes'
export type StockLevel = 'unlimited' | 'ok' | 'low' | 'out'

export type InventoryItem = {
  id: string
  name: string
  category: string
  isActive: boolean
  stockMode: StockMode
  stock: number
  lowStockThreshold: number
  level: StockLevel
  sold30d: number
  updatedAt: string
}

export type StockMovement = {
  id: string
  delta: number
  stockAfter: number
  reason: string
  orderId?: string
  actorName?: string
  note?: string
  createdAt: string
}

export type ProductCode = {
  id: string
  /** Masked: only the last 4 characters are shown. */
  preview: string
  status: 'available' | 'delivered' | 'void'
  orderId?: string
  createdAt: string
  usedAt?: string
}

type Db = PoolConnection | Awaited<ReturnType<typeof getMySQLPool>>

export function stockLevel(mode: string, stock: number, threshold: number): StockLevel {
  if (mode !== 'count' && mode !== 'codes') return 'unlimited'
  if (stock <= 0) return 'out'
  return stock <= threshold ? 'low' : 'ok'
}

const hashCode = (code: string) => createHash('sha256').update(code).digest('hex')
const mask = (code: string) => (code.length <= 4 ? '••••' : `•••• ${code.slice(-4)}`)

type InventoryRow = RowDataPacket & {
  id: string
  name: string
  category: string
  isActive: number | boolean
  stockMode: string
  stock: number
  lowStockThreshold: number
  sold30d: number | string | null
  updatedAt: Date | string
}

function toItem(row: InventoryRow): InventoryItem {
  const stockMode = (['count', 'codes'].includes(row.stockMode) ? row.stockMode : 'unlimited') as StockMode
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    isActive: Boolean(row.isActive),
    stockMode,
    stock: Number(row.stock),
    lowStockThreshold: Number(row.lowStockThreshold),
    level: stockLevel(stockMode, Number(row.stock), Number(row.lowStockThreshold)),
    sold30d: Number(row.sold30d ?? 0),
    updatedAt: iso(row.updatedAt)!,
  }
}

const SELECT = `
  SELECT p.id, p.name, c.name AS category, p.isActive, p.stockMode, p.stock, p.lowStockThreshold, p.updatedAt,
         (SELECT COUNT(*) FROM order_items oi JOIN orders o ON o.id = oi.orderId
          WHERE oi.productId = p.id AND o.status = 'Paid' AND o.paidAt >= NOW() - INTERVAL 30 DAY) AS sold30d
  FROM products p JOIN categories c ON c.id = p.categoryId
`

const LEVEL_SQL: Record<string, string> = {
  tracked: "p.stockMode IN ('count', 'codes')",
  unlimited: "p.stockMode NOT IN ('count', 'codes')",
  out: "p.stockMode IN ('count', 'codes') AND p.stock <= 0",
  low: "p.stockMode IN ('count', 'codes') AND p.stock > 0 AND p.stock <= p.lowStockThreshold",
  attention: "p.stockMode IN ('count', 'codes') AND p.stock <= p.lowStockThreshold",
}

async function lockProduct(connection: PoolConnection, productId: string) {
  const [rows] = await connection.execute<(RowDataPacket & { name: string; stockMode: string; stock: number; lowStockThreshold: number })[]>(
    'SELECT name, stockMode, stock, lowStockThreshold FROM products WHERE id = ? FOR UPDATE',
    [productId],
  )
  if (!rows[0]) throw new HttpError(404, 'Product not found')
  return { ...rows[0], stock: Number(rows[0].stock), lowStockThreshold: Number(rows[0].lowStockThreshold) }
}

async function availableCodes(db: Db, productId: string) {
  const [rows] = await db.execute<(RowDataPacket & { total: number })[]>(
    "SELECT COUNT(*) AS total FROM product_codes WHERE productId = ? AND status = 'available'",
    [productId],
  )
  return Number(rows[0]?.total ?? 0)
}

/** Sets the stock to `stockAfter` and records the movement (skipped when nothing changed). */
async function move(connection: PoolConnection, productId: string, before: number, stockAfter: number, entry: {
  reason: string
  orderId?: number | null
  actorUserId?: string | number | null
  note?: string | null
}) {
  if (stockAfter === before) return
  await connection.execute('UPDATE products SET stock = ? WHERE id = ?', [stockAfter, productId])
  await connection.execute(
    `INSERT INTO stock_movements (productId, delta, stockAfter, reason, orderId, actorUserId, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [productId, stockAfter - before, stockAfter, entry.reason, entry.orderId ?? null,
      entry.actorUserId == null ? null : Number(entry.actorUserId), entry.note?.slice(0, 300) ?? null],
  )
}

/** Queues a Telegram alert when stock falls to or below the threshold (once per crossing). */
async function alertIfLow(connection: PoolConnection, product: { name: string; lowStockThreshold: number }, before: number, after: number) {
  const becameLow = before > product.lowStockThreshold && after <= product.lowStockThreshold
  const ranOut = before > 0 && after <= 0
  if (!becameLow && !ranOut) return
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_ADMIN_CHAT_ID || !alertEnabled('stock.low')) return
  const title = after <= 0 ? '🚫 <b>Out of stock</b>' : '📉 <b>Low stock</b>'
  await notificationRepository.enqueue(connection, {
    channel: 'telegram',
    recipient: env.TELEGRAM_ADMIN_CHAT_ID,
    body: `${title}\n${escapeHtml(product.name)}: ${Math.max(after, 0)} left (alert at ${product.lowStockThreshold})`,
  })
}

export const inventoryRepository = {
  async search(filter: PageRequest & { q?: string; category?: string; level?: string }): Promise<Paged<InventoryItem>> {
    const conditions: string[] = []
    const values: (string | number)[] = []
    if (filter.q) {
      conditions.push('(p.name LIKE ? OR p.id LIKE ?)')
      values.push(`%${filter.q}%`, `%${filter.q}%`)
    }
    if (filter.category) {
      conditions.push('c.name = ?')
      values.push(filter.category)
    }
    if (filter.level && LEVEL_SQL[filter.level]) conditions.push(LEVEL_SQL[filter.level]!)
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const { limit, offset } = pageWindow(filter)
    const pool = await getMySQLPool()
    const [rows] = await pool.query<InventoryRow[]>(
      `${SELECT} ${where}
       ${orderBy(filter.sort, { name: 'p.name', category: 'c.name', stock: 'p.stock', sold30d: 'sold30d', lowStockThreshold: 'p.lowStockThreshold' },
         "(p.stockMode IN ('count', 'codes')) DESC, (p.stock <= p.lowStockThreshold) DESC, p.stock, c.name, p.name", 'p.id')}
       LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    )
    const [count] = await pool.query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM products p JOIN categories c ON c.id = p.categoryId ${where}`,
      values,
    )
    return { items: rows.map(toItem), total: Number(count[0]?.total ?? 0), page: filter.page, pageSize: filter.pageSize }
  },

  /** Counts for the dashboard and nav badge (active products only). */
  async summary() {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<(RowDataPacket & { tracked: number; low: number; out: number })[]>(
      `SELECT COALESCE(SUM(stockMode IN ('count', 'codes')), 0) AS tracked,
              COALESCE(SUM(stockMode IN ('count', 'codes') AND stock > 0 AND stock <= lowStockThreshold), 0) AS low,
              COALESCE(SUM(stockMode IN ('count', 'codes') AND stock <= 0), 0) AS \`out\`
       FROM products WHERE isActive = TRUE`,
    )
    const row = rows[0]
    return { tracked: Number(row?.tracked ?? 0), low: Number(row?.low ?? 0), out: Number(row?.out ?? 0) }
  },

  async detail(productId: string) {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<InventoryRow[]>(`${SELECT} WHERE p.id = ?`, [productId])
    if (!rows[0]) return undefined
    const [movements] = await pool.query<(RowDataPacket & {
      id: number; delta: number; stockAfter: number; reason: string; orderId: number | null
      actorName: string | null; note: string | null; createdAt: Date | string
    })[]>(
      `SELECT m.id, m.delta, m.stockAfter, m.reason, m.orderId, u.name AS actorName, m.note, m.createdAt
       FROM stock_movements m LEFT JOIN users u ON u.id = m.actorUserId
       WHERE m.productId = ? ORDER BY m.id DESC LIMIT 50`,
      [productId],
    )
    const [codes] = await pool.query<(RowDataPacket & {
      id: number; code: string; status: string; orderId: number | null; createdAt: Date | string; usedAt: Date | string | null
    })[]>(
      `SELECT pc.id, pc.code, pc.status, oi.orderId, pc.createdAt, pc.usedAt
       FROM product_codes pc LEFT JOIN order_items oi ON oi.id = pc.orderItemId
       WHERE pc.productId = ? ORDER BY (pc.status = 'available') DESC, pc.id DESC LIMIT 100`,
      [productId],
    )
    const [codeCounts] = await pool.query<(RowDataPacket & { status: string; total: number })[]>(
      'SELECT status, COUNT(*) AS total FROM product_codes WHERE productId = ? GROUP BY status',
      [productId],
    )
    return {
      item: toItem(rows[0]),
      movements: movements.map((row): StockMovement => ({
        id: String(row.id),
        delta: Number(row.delta),
        stockAfter: Number(row.stockAfter),
        reason: row.reason,
        orderId: row.orderId === null ? undefined : String(row.orderId),
        actorName: row.actorName ?? undefined,
        note: row.note ?? undefined,
        createdAt: iso(row.createdAt)!,
      })),
      codes: codes.map((row): ProductCode => ({
        id: String(row.id),
        preview: mask(row.code),
        status: row.status as ProductCode['status'],
        orderId: row.orderId === null ? undefined : String(row.orderId),
        createdAt: iso(row.createdAt)!,
        usedAt: iso(row.usedAt),
      })),
      codeCounts: Object.fromEntries(codeCounts.map((row) => [row.status, Number(row.total)])) as Record<string, number>,
    }
  },

  async inTransaction<T>(work: (connection: PoolConnection) => Promise<T>) {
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
  },

  /** Changes tracking mode / alert threshold. Switching to 'codes' sets stock to the available codes. */
  async configure(productId: string, settings: { stockMode?: StockMode; lowStockThreshold?: number }, actorUserId: string) {
    return this.inTransaction(async (connection) => {
      const product = await lockProduct(connection, productId)
      const mode = settings.stockMode ?? product.stockMode
      await connection.execute(
        'UPDATE products SET stockMode = ?, lowStockThreshold = ? WHERE id = ?',
        [mode, settings.lowStockThreshold ?? product.lowStockThreshold, productId],
      )
      if (mode === 'codes' && product.stockMode !== 'codes') {
        const after = await availableCodes(connection, productId)
        await move(connection, productId, product.stock, after, { reason: 'mode', actorUserId, note: 'Switched to code pool' })
      }
    })
  },

  /** Manual stock change for count-tracked products. */
  async adjust(productId: string, change: { mode: 'add' | 'remove' | 'set'; quantity: number; note?: string }, actorUserId: string) {
    return this.inTransaction(async (connection) => {
      const product = await lockProduct(connection, productId)
      if (product.stockMode !== 'count') {
        throw new HttpError(409, product.stockMode === 'codes'
          ? 'This product uses a code pool: add or void codes instead'
          : 'Turn on stock tracking for this product first')
      }
      const after = change.mode === 'set' ? change.quantity
        : change.mode === 'add' ? product.stock + change.quantity
          : product.stock - change.quantity
      if (after < 0) throw new HttpError(409, `Only ${product.stock} in stock`)
      await move(connection, productId, product.stock, after, {
        reason: change.mode === 'add' ? 'restock' : 'adjust',
        actorUserId,
        note: change.note,
      })
      await alertIfLow(connection, product, product.stock, after)
    })
  },

  /** Adds codes to the pool (duplicates are skipped) and syncs stock. */
  async addCodes(productId: string, codes: string[], actorUserId: string, note?: string) {
    return this.inTransaction(async (connection) => {
      const product = await lockProduct(connection, productId)
      if (product.stockMode !== 'codes') throw new HttpError(409, 'Switch this product to "Code pool" first')
      let added = 0
      for (const code of codes) {
        const [result] = await connection.execute<ResultSetHeader>(
          'INSERT IGNORE INTO product_codes (productId, code, codeHash, addedBy) VALUES (?, ?, ?, ?)',
          [productId, code, hashCode(code), Number(actorUserId)],
        )
        added += result.affectedRows
      }
      const after = await availableCodes(connection, productId)
      await move(connection, productId, product.stock, after, {
        reason: 'codes_added',
        actorUserId,
        note: note || `${added} code${added === 1 ? '' : 's'} added`,
      })
      return { added, duplicates: codes.length - added }
    })
  },

  /** Voids an unused code (e.g. it was invalid) and syncs stock. */
  async voidCode(productId: string, codeId: string, actorUserId: string) {
    return this.inTransaction(async (connection) => {
      const product = await lockProduct(connection, productId)
      const [result] = await connection.execute<ResultSetHeader>(
        "UPDATE product_codes SET status = 'void', usedAt = NOW() WHERE id = ? AND productId = ? AND status = 'available'",
        [Number(codeId), productId],
      )
      if (!result.affectedRows) throw new HttpError(409, 'Only available codes can be voided')
      const after = await availableCodes(connection, productId)
      await move(connection, productId, product.stock, after, { reason: 'code_voided', actorUserId })
      await alertIfLow(connection, product, product.stock, after)
    })
  },

  /**
   * Takes stock for a paid order (call inside the transaction that marks it paid). Idempotent:
   * count-tracked products are adjusted to the order's net quantity; code-pool items that are not
   * delivered yet get the next available code and are marked delivered.
   */
  async consumeForOrder(connection: PoolConnection, orderId: number, paymentMethod: PaymentMethod | 'wallet' | null) {
    // A stock problem must never block a payment from being recorded: undo only the stock work.
    await connection.query('SAVEPOINT stock_consume')
    try {
      await consume(connection, orderId, paymentMethod)
      await connection.query('RELEASE SAVEPOINT stock_consume')
    } catch (error) {
      await connection.query('ROLLBACK TO SAVEPOINT stock_consume')
      console.error(`Stock update failed for order #${orderId}; the order was still marked paid.`, error)
    }
  },

  /** Returns count-tracked stock taken by an order (e.g. a paid order marked failed). Codes already shown are not returned. */
  async releaseForOrder(connection: PoolConnection, orderId: number, actorUserId?: string) {
    await releaseStock(connection, orderId, actorUserId)
  },
}

async function consume(connection: PoolConnection, orderId: number, paymentMethod: PaymentMethod | 'wallet' | null) {
  const [lines] = await connection.execute<(RowDataPacket & {
    lineId: number; productId: string; productName: string; deliveryStatus: string | null; hasCode: number
  })[]>(
    `SELECT oi.id AS lineId, oi.productId, oi.productName, d.status AS deliveryStatus,
            EXISTS(SELECT 1 FROM product_codes pc WHERE pc.orderItemId = oi.id) AS hasCode
     FROM order_items oi LEFT JOIN digital_deliveries d ON d.orderItemId = oi.id
     WHERE oi.orderId = ? ORDER BY oi.id`,
    [orderId],
  )
  const byProduct = new Map<string, typeof lines>()
  for (const line of lines) byProduct.set(line.productId, [...(byProduct.get(line.productId) ?? []), line])

  for (const [productId, productLines] of [...byProduct].sort(([a], [b]) => a.localeCompare(b))) {
    const product = await lockProduct(connection, productId).catch(() => undefined)
    if (!product) continue
    if (product.stockMode === 'count') {
      const [net] = await connection.execute<(RowDataPacket & { net: number | string | null })[]>(
        "SELECT SUM(delta) AS net FROM stock_movements WHERE orderId = ? AND productId = ? AND reason IN ('sale', 'release')",
        [orderId, productId],
      )
      const delta = -productLines.length - Number(net[0]?.net ?? 0)
      if (delta) {
        // May go below zero if two orders race for the last unit; the admin sees "oversold".
        await move(connection, productId, product.stock, product.stock + delta, { reason: 'sale', orderId })
        await alertIfLow(connection, product, product.stock, product.stock + delta)
      }
    } else if (product.stockMode === 'codes') {
      let assigned = 0
      for (const line of productLines) {
        if (line.deliveryStatus === 'Delivered' || line.hasCode) continue
        const [codes] = await connection.execute<(RowDataPacket & { id: number; code: string })[]>(
          "SELECT id, code FROM product_codes WHERE productId = ? AND status = 'available' ORDER BY id LIMIT 1 FOR UPDATE",
          [productId],
        )
        const code = codes[0]
        if (!code) break // left pending in the fulfillment queue
        await connection.execute(
          "UPDATE product_codes SET status = 'delivered', orderItemId = ?, usedAt = NOW() WHERE id = ?",
          [line.lineId, code.id],
        )
        await connection.execute(
          `INSERT INTO digital_deliveries (orderItemId, status, deliveryData, deliveredAt, deliveredBy)
           VALUES (?, 'Delivered', ?, NOW(), NULL)
           ON DUPLICATE KEY UPDATE status = 'Delivered', deliveryData = VALUES(deliveryData),
             deliveredAt = COALESCE(deliveredAt, NOW()), deliveredBy = NULL`,
          [line.lineId, code.code],
        )
        await recordOrderEvent(connection, {
          orderId,
          type: 'order.delivered',
          paymentMethod: paymentMethod as PaymentMethod | null,
          source: 'system',
          message: line.productName,
          metadata: { lineId: line.lineId, auto: true },
        })
        assigned += 1
      }
      if (assigned) {
        const after = await availableCodes(connection, productId)
        await move(connection, productId, product.stock, after, { reason: 'sale', orderId, note: `${assigned} code${assigned === 1 ? '' : 's'} auto-delivered` })
        await alertIfLow(connection, product, product.stock, after)
      }
    }
  }
}

async function releaseStock(connection: PoolConnection, orderId: number, actorUserId?: string) {
  const [rows] = await connection.execute<(RowDataPacket & { productId: string; net: number | string })[]>(
    `SELECT productId, SUM(delta) AS net FROM stock_movements
     WHERE orderId = ? AND reason IN ('sale', 'release') GROUP BY productId HAVING SUM(delta) < 0`,
    [orderId],
  )
  for (const row of rows) {
    const product = await lockProduct(connection, row.productId).catch(() => undefined)
    if (!product || product.stockMode !== 'count') continue
    await move(connection, row.productId, product.stock, product.stock - Number(row.net), {
      reason: 'release',
      orderId,
      actorUserId,
      note: `Returned from order #${orderId}`,
    })
  }
}
