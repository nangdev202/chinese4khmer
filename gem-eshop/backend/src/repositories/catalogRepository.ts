import type { RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import type { CatalogProduct } from '../data/catalog.js'

type CatalogRow = RowDataPacket & Omit<CatalogProduct, 'badge' | 'sourceUrl'> & {
  badge: string | null
  sourceUrl: string | null
}

function toCatalogProduct(row: CatalogRow): CatalogProduct {
  const { badge, sourceUrl, ...product } = row
  return {
    ...product,
    ...(badge !== null ? { badge } : {}),
    ...(sourceUrl !== null ? { sourceUrl } : {}),
  }
}

const productSelect = `
  SELECT p.id, p.name, c.name AS category, p.price, p.priceLabel, p.badge,
         p.art, p.image, p.symbol, p.detail, p.sourceUrl
  FROM products p
  JOIN categories c ON c.id = p.categoryId
  WHERE p.isActive = TRUE
`

export const catalogRepository = {
  async list(category?: string, query?: string): Promise<CatalogProduct[]> {
    const pool = await getMySQLPool()
    const conditions: string[] = []
    const values: string[] = []
    if (category) {
      conditions.push('c.name = ?')
      values.push(category)
    }
    if (query) {
      conditions.push('(p.name LIKE ? OR c.name LIKE ? OR p.detail LIKE ?)')
      const likeQuery = `%${query}%`
      values.push(likeQuery, likeQuery, likeQuery)
    }
    const where = conditions.length > 0 ? `AND ${conditions.join(' AND ')}` : ''
    const [rows] = await pool.execute<CatalogRow[]>(
      `${productSelect} ${where} ORDER BY p.name`,
      values,
    )
    return rows.map(toCatalogProduct)
  },

  async findById(productId: string): Promise<CatalogProduct | undefined> {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<CatalogRow[]>(
      `${productSelect} AND p.id = ? LIMIT 1`,
      [productId],
    )
    return rows[0] ? toCatalogProduct(rows[0]) : undefined
  },
}
