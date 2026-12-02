import type { RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import type { CatalogProduct } from '../data/catalog.js'
import { stockLevel } from './inventoryRepository.js'

/** Storefront stock state. `stockLeft` is only sent when stock is low. */
export type Availability = 'in_stock' | 'low_stock' | 'out_of_stock'
/** `salesRank` is 1 for the best seller of the last 60 days; unset for products with no recent sales. */
export type StorefrontProduct = CatalogProduct & { availability: Availability; stockLeft?: number; salesRank?: number }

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

const RANK_WINDOW_DAYS = 60
const RANK_CACHE_MS = 60_000
let rankCache: { at: number; ranks: Map<string, number> } | undefined

/**
 * Best sellers by paid units over the last 60 days (ties: most recent sale first). Cached for a
 * minute so the storefront list stays one cheap query. Raw sales counts are never exposed.
 */
async function salesRanks() {
  if (rankCache && Date.now() - rankCache.at < RANK_CACHE_MS) return rankCache.ranks
  const pool = await getMySQLPool()
  const [rows] = await pool.query<(RowDataPacket & { productId: string })[]>(
    `SELECT oi.productId
     FROM order_items oi
     JOIN orders o ON o.id = oi.orderId
     JOIN products p ON p.id = oi.productId AND p.isActive = TRUE
     WHERE o.status = 'Paid' AND o.orderType = 'purchase'
       AND COALESCE(o.paidAt, o.createdAt) >= NOW() - INTERVAL ? DAY
     GROUP BY oi.productId
     ORDER BY COUNT(*) DESC, MAX(COALESCE(o.paidAt, o.createdAt)) DESC`,
    [RANK_WINDOW_DAYS],
  )
  const ranks = new Map(rows.map((row, index) => [String(row.productId), index + 1]))
  rankCache = { at: Date.now(), ranks }
  return ranks
}

function withRank(product: StorefrontProduct, ranks: Map<string, number>): StorefrontProduct {
  const rank = ranks.get(product.id)
  return rank ? { ...product, salesRank: rank } : product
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
    const [[rows], ranks] = await Promise.all([
      pool.execute<CatalogRow[]>(`${productSelect} ${where} ORDER BY p.name`, values),
      salesRanks(),
    ])
    return rows.map((row) => withRank(toCatalogProduct(row), ranks))
  },

  async findById(productId: string): Promise<StorefrontProduct | undefined> {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<CatalogRow[]>(
      `${productSelect} AND p.id = ? LIMIT 1`,
      [productId],
    )
    return rows[0] ? withRank(toCatalogProduct(rows[0]), await salesRanks()) : undefined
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
