import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { randomUUID } from 'node:crypto'
import { getMySQLPool } from '../database/pool.js'
import { iso } from '../utils/validation.js'

/** `automatic` = sale applied without a code; `code` = coupon entered at checkout. */
export type PromotionKind = 'automatic' | 'code'
/** What the discount applies to. */
export type PromotionScope = 'all' | 'category' | 'product'
export type DiscountType = 'percentage' | 'fixed'

export type Promotion = {
  id: string
  name: string
  kind: PromotionKind
  code?: string
  type: DiscountType
  value: number
  scope: PromotionScope
  /** Category names (scope category) or product ids (scope product). */
  targets: string[]
  minOrderAmount?: number
  maxUses?: number
  maxUsesPerCustomer?: number
  /** Orders that used it and did not fail. */
  uses: number
  /** Total discount given on those orders. */
  discountGiven: number
  isActive: boolean
  startsAt: string
  endsAt?: string
  createdAt: string
  updatedAt: string
}

export type PromotionInput = {
  name: string
  kind: PromotionKind
  code?: string | null
  type: DiscountType
  value: number
  scope: PromotionScope
  targets: string[]
  minOrderAmount?: number | null
  maxUses?: number | null
  maxUsesPerCustomer?: number | null
  isActive: boolean
  startsAt?: string | null
  endsAt?: string | null
}

type PromotionRow = RowDataPacket & {
  id: string
  name: string
  kind: string
  code: string | null
  type: string
  value: number | string
  scope: string
  targets: string | null
  minOrderAmount: number | string | null
  maxUses: number | null
  maxUsesPerCustomer: number | null
  uses: number | string
  discountGiven: number | string | null
  isActive: number | boolean
  startsAt: Date | string
  endsAt: Date | string | null
  createdAt: Date | string
  updatedAt: Date | string
}

const SELECT = `
  SELECT p.id, p.name, p.kind, p.code, p.type, p.value, p.scope, p.targets, p.minOrderAmount, p.maxUses,
         p.maxUsesPerCustomer, p.isActive, p.startsAt, p.endsAt, p.createdAt, p.updatedAt,
         COALESCE(u.uses, 0) + COALESCE(s.uses, 0) AS uses,
         COALESCE(u.discountGiven, 0) + COALESCE(s.discountGiven, 0) AS discountGiven
  FROM promotions p
  LEFT JOIN (
    SELECT r.promotionId, COUNT(*) AS uses, SUM(r.amount) AS discountGiven
    FROM promotion_redemptions r JOIN orders o ON o.id = r.orderId
    WHERE o.status <> 'Failed'
    GROUP BY r.promotionId
  ) u ON u.promotionId = p.id
  LEFT JOIN (
    SELECT oi.promotionId, COUNT(DISTINCT oi.orderId) AS uses, SUM(oi.listPrice - oi.unitPrice) AS discountGiven
    FROM order_items oi JOIN orders o ON o.id = oi.orderId
    WHERE oi.promotionId IS NOT NULL AND o.status <> 'Failed'
    GROUP BY oi.promotionId
  ) s ON s.promotionId = p.id
`

function parseTargets(value: string | null) {
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

function toPromotion(row: PromotionRow): Promotion {
  const scope = row.scope === 'category' || row.scope === 'product' ? row.scope : 'all'
  return {
    id: row.id,
    // Older rows (code-only promotions) have no name: fall back to the code.
    name: row.name || row.code || 'Promotion',
    kind: row.kind === 'automatic' ? 'automatic' : 'code',
    ...(row.code ? { code: row.code } : {}),
    type: row.type === 'fixed' ? 'fixed' : 'percentage',
    value: Number(row.value),
    scope,
    targets: scope === 'all' ? [] : parseTargets(row.targets),
    ...(row.minOrderAmount != null && Number(row.minOrderAmount) > 0 ? { minOrderAmount: Number(row.minOrderAmount) } : {}),
    ...(row.maxUses != null ? { maxUses: Number(row.maxUses) } : {}),
    ...(row.maxUsesPerCustomer != null ? { maxUsesPerCustomer: Number(row.maxUsesPerCustomer) } : {}),
    uses: Number(row.uses),
    discountGiven: Number(row.discountGiven ?? 0),
    isActive: Boolean(row.isActive),
    startsAt: iso(row.startsAt)!,
    ...(row.endsAt ? { endsAt: iso(row.endsAt) } : {}),
    createdAt: iso(row.createdAt)!,
    updatedAt: iso(row.updatedAt)!,
  }
}

/** Column values for INSERT/UPDATE; dates are ISO strings converted to MySQL DATETIME. */
function columns(input: PromotionInput) {
  const toDate = (value?: string | null) => value ? new Date(value) : null
  return {
    name: input.name,
    kind: input.kind,
    code: input.kind === 'code' ? input.code?.toUpperCase() ?? null : null,
    type: input.type,
    value: input.value,
    scope: input.scope,
    targets: input.scope === 'all' ? null : JSON.stringify(input.targets),
    minOrderAmount: input.minOrderAmount ?? null,
    maxUses: input.kind === 'code' ? input.maxUses ?? null : null,
    maxUsesPerCustomer: input.kind === 'code' ? input.maxUsesPerCustomer ?? null : null,
    isActive: input.isActive,
    endsAt: toDate(input.endsAt),
  }
}

export const promotionRepository = {
  async search(filter: { q?: string } = {}) {
    const pool = await getMySQLPool()
    const where = filter.q ? 'WHERE p.name LIKE ? OR p.code LIKE ?' : ''
    const values = filter.q ? [`%${filter.q}%`, `%${filter.q}%`] : []
    const [rows] = await pool.query<PromotionRow[]>(`${SELECT} ${where} ORDER BY p.isActive DESC, p.createdAt DESC`, values)
    return rows.map(toPromotion)
  },

  /** Switched on and inside their date window right now. */
  async listLive() {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<PromotionRow[]>(
      `${SELECT} WHERE p.isActive = TRUE AND p.startsAt <= NOW() AND (p.endsAt IS NULL OR p.endsAt > NOW())`,
    )
    return rows.map(toPromotion)
  },

  async findById(id: string) {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<PromotionRow[]>(`${SELECT} WHERE p.id = ?`, [id])
    return rows[0] ? toPromotion(rows[0]) : undefined
  },

  async findByCode(code: string) {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<PromotionRow[]>(`${SELECT} WHERE p.code = ?`, [code.trim().toUpperCase()])
    return rows[0] ? toPromotion(rows[0]) : undefined
  },

  async create(input: PromotionInput) {
    const id = randomUUID()
    const values = columns(input)
    const pool = await getMySQLPool()
    await pool.query(
      `INSERT INTO promotions (id, name, kind, code, type, value, scope, targets, minOrderAmount, maxUses,
                               maxUsesPerCustomer, isActive, startsAt, endsAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, NOW()), ?)`,
      [id, values.name, values.kind, values.code, values.type, values.value, values.scope, values.targets,
        values.minOrderAmount, values.maxUses, values.maxUsesPerCustomer, values.isActive,
        input.startsAt ? new Date(input.startsAt) : null, values.endsAt],
    )
    return (await this.findById(id))!
  },

  async update(id: string, input: PromotionInput) {
    const values = columns(input)
    const pool = await getMySQLPool()
    const [result] = await pool.query<ResultSetHeader>(
      `UPDATE promotions SET name = ?, kind = ?, code = ?, type = ?, value = ?, scope = ?, targets = ?,
              minOrderAmount = ?, maxUses = ?, maxUsesPerCustomer = ?, isActive = ?,
              startsAt = COALESCE(?, startsAt), endsAt = ?
       WHERE id = ?`,
      [values.name, values.kind, values.code, values.type, values.value, values.scope, values.targets,
        values.minOrderAmount, values.maxUses, values.maxUsesPerCustomer, values.isActive,
        input.startsAt ? new Date(input.startsAt) : null, values.endsAt, id],
    )
    return result.affectedRows ? this.findById(id) : undefined
  },

  async setActive(id: string, isActive: boolean) {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>('UPDATE promotions SET isActive = ? WHERE id = ?', [isActive, id])
    return result.affectedRows ? this.findById(id) : undefined
  },

  async delete(id: string) {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>('DELETE FROM promotions WHERE id = ?', [id])
    return result.affectedRows > 0
  },

  /** Inside the order transaction: lock the promotion, re-check its limits, and record the use. */
  async redeem(connection: PoolConnection, redemption: {
    promotionId: string; orderId: number; userId: number; amount: number
    /** False for shared walk-in (POS) orders, where "per customer" cannot be told apart. */
    checkCustomerLimit?: boolean
  }) {
    const [[promotion]] = await connection.query<RowDataPacket[]>(
      'SELECT maxUses, maxUsesPerCustomer FROM promotions WHERE id = ? FOR UPDATE',
      [redemption.promotionId],
    )
    if (!promotion) return 'gone' as const
    const [[counts]] = await connection.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total, COALESCE(SUM(r.userId = ?), 0) AS mine
       FROM promotion_redemptions r JOIN orders o ON o.id = r.orderId
       WHERE r.promotionId = ? AND o.status <> 'Failed'`,
      [redemption.userId, redemption.promotionId],
    )
    if (promotion.maxUses != null && Number(counts?.total) >= Number(promotion.maxUses)) return 'used_up' as const
    if (redemption.checkCustomerLimit !== false && promotion.maxUsesPerCustomer != null
      && Number(counts?.mine) >= Number(promotion.maxUsesPerCustomer)) return 'customer_limit' as const
    await connection.execute(
      'INSERT INTO promotion_redemptions (promotionId, orderId, userId, amount) VALUES (?, ?, ?, ?)',
      [redemption.promotionId, redemption.orderId, redemption.userId, redemption.amount],
    )
    return 'ok' as const
  },

  /** Non-failed uses of one promotion by one customer (for quotes; orders re-check under lock). */
  async usesBy(promotionId: string, userId: number) {
    const pool = await getMySQLPool()
    const [[row]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS uses FROM promotion_redemptions r JOIN orders o ON o.id = r.orderId
       WHERE r.promotionId = ? AND r.userId = ? AND o.status <> 'Failed'`,
      [promotionId, userId],
    )
    return Number(row?.uses ?? 0)
  },
}
