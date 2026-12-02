import type { RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import type { CatalogProduct } from '../data/catalog.js'
import { stockLevel } from './inventoryRepository.js'

/** Storefront stock state. `stockLeft` is only sent when stock is low. */
export type Availability = 'in_stock' | 'low_stock' | 'out_of_stock'
export type StorefrontProduct = CatalogProduct & { availability: Availability; stockLeft?: number }

type CatalogRow = RowDataPacket & Omit<CatalogProduct, 'badge' | 'sourceUrl'> & {
  badge: string | null
  sourceUrl: string | null
  stockMode: string
  stock: number
  lowStockThreshold: number
}

function toCatalogProduct(row: CatalogRow): StorefrontProduct {
  const { badge, sourceUrl, stockMode, stock, lowStockThreshold, ...product } = row
  const level = stockLevel(stockMode, Number(stock), Number(lowStockThreshold))
  return {
    ...product,
    price: Number(product.price),
    ...(badge !== null ? { badge } : {}),
    ...(sourceUrl !== null ? { sourceUrl } : {}),
    availability: level === 'out' ? 'out_of_stock' : level === 'low' ? 'low_stock' : 'in_stock',
    ...(level === 'low' ? { stockLeft: Number(stock) } : {}),
  }
}

const productSelect = `
  SELECT p.id, p.name, c.name AS category, p.price, p.priceLabel, p.badge,
         p.art, p.image, p.symbol, p.detail, p.sourceUrl, p.stockMode, p.stock, p.lowStockThreshold
  FROM products p
  JOIN categories c ON c.id = p.categoryId
  WHERE p.isActive = TRUE
`

export const catalogRepository = {
  async list(category?: string, query?: string): Promise<StorefrontProduct[]> {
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

  async findById(productId: string): Promise<StorefrontProduct | undefined> {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<CatalogRow[]>(
      `${productSelect} AND p.id = ? LIMIT 1`,
      [productId],
    )
    return rows[0] ? toCatalogProduct(rows[0]) : undefined
  },

  /** Units available for count/code-tracked products (undefined = not tracked). */
  async stockFor(productIds: string[]) {
    if (!productIds.length) return new Map<string, number>()
    const pool = await getMySQLPool()
    const [rows] = await pool.query<(RowDataPacket & { id: string; stock: number })[]>(
      "SELECT id, stock FROM products WHERE id IN (?) AND stockMode IN ('count', 'codes')",
      [productIds],
    )
    return new Map(rows.map((row) => [row.id, Number(row.stock)]))
  },
}
