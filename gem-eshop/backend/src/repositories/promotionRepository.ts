import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'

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
  type: string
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

const SELECT = `
  SELECT id, code, type, value, minOrderAmount, maxUses, currentUses, isActive, startsAt, endsAt, createdAt, updatedAt
  FROM promotions
`