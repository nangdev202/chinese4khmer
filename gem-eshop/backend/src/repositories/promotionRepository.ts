import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { randomUUID } from 'node:crypto'
import { getMySQLPool } from '../database/pool.js'
import { iso } from '../utils/validation.js'

export type AdminPromotion = {
  id: string
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrderAmount?: number | null
  maxUses?: number | null
  currentUses: number
  isActive: boolean
  startsAt: string
  endsAt?: string | null
  createdAt: string
  updatedAt: string
}

type PromotionRow = RowDataPacket & {
  id: string
  code: string
  type: 'percentage' | 'fixed'
  value: number | string
  minOrderAmount?: number | null
  maxUses?: number | null
  currentUses: number | string
  isActive: number | boolean
  startsAt: Date | string
  endsAt?: Date | string | null
  createdAt: Date | string
  updatedAt: Date | string
}

const SELECT = `
  SELECT id, code, type, value, minOrderAmount, maxUses, currentUses, isActive, startsAt, endsAt, createdAt, updatedAt
  FROM promotions
`

function toPromotion(row: PromotionRow): AdminPromotion {
  return {
    id: row.id,
    code: row.code,
    type: row.type,
    value: Number(row.value),
    minOrderAmount: row.minOrderAmount == null ? undefined : Number(row.minOrderAmount),
    maxUses: row.maxUses == null ? undefined : Number(row.maxUses),
    currentUses: Number(row.currentUses),
    isActive: Boolean(row.isActive),
    startsAt: iso(row.startsAt)!,
    endsAt: row.endsAt == null ? undefined : iso(row.endsAt) ?? undefined,
    createdAt: iso(row.createdAt)!,
    updatedAt: iso(row.updatedAt)!,
  }
}

export const promotionRepository = {
  async search(filter: { q?: string; isActive?: boolean }) {
    const conditions: string[] = []
    const values: (string | number | boolean)[] = []
    if (filter.q) {
      conditions.push('(code LIKE ? OR id LIKE ?)')
      values.push(`%${filter.q}%`, `%${filter.q}%`)
    }
    if (filter.isActive !== undefined) {
      conditions.push('isActive = ?')
      values.push(filter.isActive)
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const pool = await getMySQLPool()
    const [rows] = await pool.query<PromotionRow[]>(`${SELECT} ${where} ORDER BY createdAt DESC`, values)
    return rows.map(toPromotion)
  },

  async findByCode(code: string) {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<PromotionRow[]>(`${SELECT} WHERE code = ?`, [code])
    return rows[0] ? toPromotion(rows[0]) : undefined
  },

  async create(code: string, input: { type: 'percentage' | 'fixed'; value: number; minOrderAmount?: number | null; maxUses?: number | null; isActive?: boolean }) {
    const pool = await getMySQLPool()
    await pool.execute(
      `INSERT INTO promotions (id, code, type, value, minOrderAmount, maxUses, isActive)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [randomUUID(), code, input.type, input.value, input.minOrderAmount ?? null, input.maxUses ?? null, input.isActive ?? true],
    )
    return await this.findByCode(code)
  },

  async update(code: string, input: { code?: string; type?: 'percentage' | 'fixed'; value?: number; minOrderAmount?: number | null; maxUses?: number | null; isActive?: boolean }) {
    const columns: Record<string, unknown> = {}
    for (const key of ['code', 'type', 'value', 'minOrderAmount', 'maxUses', 'isActive'] as const) {
      if (input[key] !== undefined) columns[key] = input[key] ?? null
    }
    if (!Object.keys(columns).length) return await this.findByCode(code)
    const sets = Object.keys(columns).map((column) => `${column} = ?`)
    const pool = await getMySQLPool()
    const [result] = await pool.query<ResultSetHeader>(
      `UPDATE promotions SET ${sets.join(', ')} WHERE code = ?`,
      [...Object.values(columns), code],
    )
    if (!result.affectedRows) return undefined
    return await this.findByCode(input.code ?? code)
  },

  async delete(code: string) {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>('DELETE FROM promotions WHERE code = ?', [code])
    return result.affectedRows > 0
  },
}