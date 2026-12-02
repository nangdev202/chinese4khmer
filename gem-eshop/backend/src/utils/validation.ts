import { z } from 'zod'

/** Numeric database ID in a URL parameter or body (e.g. "42"). */
export const idSchema = z.string().regex(/^[1-9]\d{0,15}$/, 'Invalid ID')

/** ?page=&pageSize= for paginated admin lists. */
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  /** "field:asc" or "field:desc"; each list maps allowed fields to columns (see orderBy). */
  sort: z.string().regex(/^[a-zA-Z0-9]{1,30}:(asc|desc)$/).optional().or(z.literal('').transform(() => undefined)),
})

export type PageRequest = z.infer<typeof pageQuery>

/** One page of a list plus the total number of matching rows. */
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number }

/** Optional trimmed search text; empty strings become undefined. */
export const searchText = z.string().trim().max(100).optional().transform((value) => value || undefined)

/**
 * ORDER BY for a `sort` request. Only fields in `columns` are accepted (they map to trusted SQL),
 * so user input never reaches the query; anything else falls back to `fallback`.
 * `tieBreak` keeps paging stable when values repeat.
 */
export function orderBy(sort: string | undefined, columns: Record<string, string>, fallback: string, tieBreak = '') {
  const [field, direction] = sort?.split(':') ?? []
  const column = field ? columns[field] : undefined
  if (!column) return `ORDER BY ${fallback}`
  return `ORDER BY ${column} ${direction === 'asc' ? 'ASC' : 'DESC'}${tieBreak ? `, ${tieBreak}` : ''}`
}

/** LIMIT/OFFSET for a page request. */
export function pageWindow({ page, pageSize }: PageRequest) {
  return { limit: pageSize, offset: (page - 1) * pageSize }
}

/** Converts DATETIME/TIMESTAMP values from mysql2 to ISO strings. */
export function iso(value: Date | string | null | undefined) {
  return value ? new Date(value).toISOString() : undefined
}

/** True for a MySQL duplicate-key error. */
export function isDuplicateKey(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ER_DUP_ENTRY'
}

/** True when `value` has at most 2 decimals. Floats make 10.15 * 100 = 1014.9999…, so exact equality is wrong. */
export const isWholeCents = (value: number) => Number.isFinite(value) && Math.abs(Math.round(value * 100) - value * 100) < 1e-6

/** Rounds to cents (removes float noise such as 10.149999999). */
export const toCents = (value: number) => Math.round(value * 100) / 100
