import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { stockLevel, type StockLevel, type StockMode } from './inventoryRepository.js'
import { iso, orderBy, pageWindow, type PageRequest, type Paged } from '../utils/validation.js'

/** A product as managed in the admin panel (includes inactive products and sales figures). */
export type AdminProduct = {
  id: string
  name: string
  category: string
  price: number
  priceLabel: string
  badge?: string
  art: string
  image: string
  symbol: string
  detail: string
  sourceUrl?: string
  isActive: boolean
  managedBy: 'seed' | 'admin'
  stockMode: StockMode
  stock: number
  stockLevel: StockLevel
  sold: number
  updatedAt: string
}

export type ProductInput = {
  name: string
  category: string
  price: number
  priceLabel: string
  badge?: string | null
  art: string
  image: string
  symbol: string
  detail: string
  sourceUrl?: string | null
  isActive: boolean
}

type ProductRow = RowDataPacket & {
  id: string
  name: string
  category: string
  price: number | string
  priceLabel: string
  badge: string | null
  art: string
  image: string
  symbol: string
  detail: string
  sourceUrl: string | null
  isActive: number | boolean
  managedBy: string
  stockMode: string
  stock: number
  lowStockThreshold: number
  sold: number | string | null
  updatedAt: Date | string
}

function toProduct(row: ProductRow): AdminProduct {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    priceLabel: row.priceLabel,
    badge: row.badge ?? undefined,
    art: row.art,
    image: row.image,
    symbol: row.symbol,
    detail: row.detail,
    sourceUrl: row.sourceUrl ?? undefined,
    isActive: Boolean(row.isActive),
    managedBy: row.managedBy === 'admin' ? 'admin' : 'seed',
    stockMode: (['count', 'codes'].includes(row.stockMode) ? row.stockMode : 'unlimited') as StockMode,
    stock: Number(row.stock),
    stockLevel: stockLevel(row.stockMode, Number(row.stock), Number(row.lowStockThreshold)),
    sold: Number(row.sold ?? 0),
    updatedAt: iso(row.updatedAt)!,
  }
}

const SELECT = `
  SELECT p.id, p.name, c.name AS category, p.price, p.priceLabel, p.badge, p.art, p.image, p.symbol,
         p.detail, p.sourceUrl, p.isActive, p.managedBy, p.stockMode, p.stock, p.lowStockThreshold, p.updatedAt,
         (SELECT COUNT(*) FROM order_items oi JOIN orders o ON o.id = oi.orderId
          WHERE oi.productId = p.id AND o.status = 'Paid') AS sold
  FROM products p JOIN categories c ON c.id = p.categoryId
`

export const productAdminRepository = {
  async search(filter: PageRequest & { q?: string; category?: string; status?: 'active' | 'hidden' }): Promise<Paged<AdminProduct>> {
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
    if (filter.status) conditions.push(filter.status === 'active' ? 'p.isActive = TRUE' : 'p.isActive = FALSE')
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const { limit, offset } = pageWindow(filter)
    const pool = await getMySQLPool()
    const [rows] = await pool.query<ProductRow[]>(
      `${SELECT} ${where} ${orderBy(filter.sort, { name: 'p.name', category: 'c.name', price: 'p.price', sold: 'sold', stock: 'p.stock', updatedAt: 'p.updatedAt' }, 'c.name, p.name', 'p.id')} LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    )
    const [count] = await pool.query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM products p JOIN categories c ON c.id = p.categoryId ${where}`,
      values,
    )
    return { items: rows.map(toProduct), total: Number(count[0]?.total ?? 0), page: filter.page, pageSize: filter.pageSize }
  },

  async findById(id: string) {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<ProductRow[]>(`${SELECT} WHERE p.id = ?`, [id])
    return rows[0] ? toProduct(rows[0]) : undefined
  },

  async categories() {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<(RowDataPacket & { name: string; products: number })[]>(
      `SELECT c.name, COUNT(p.id) AS products FROM categories c
       LEFT JOIN products p ON p.categoryId = c.id GROUP BY c.id, c.name ORDER BY c.name`,
    )
    return rows.map((row) => ({ name: row.name, products: Number(row.products) }))
  },

  /** Adds a category. Returns false when the name or slug is taken. */
  async createCategory(name: string) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `category-${Date.now()}`
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>('INSERT IGNORE INTO categories (name, slug) VALUES (?, ?)', [name, slug])
    return result.affectedRows > 0
  },

  /** Shows or hides several products at once (marks them admin-managed). Returns how many changed. */
  async setActive(ids: string[], isActive: boolean) {
    const pool = await getMySQLPool()
    const [result] = await pool.query<ResultSetHeader>(
      "UPDATE products SET isActive = ?, managedBy = 'admin' WHERE id IN (?)",
      [isActive, ids],
    )
    return result.affectedRows
  },

  /** Creates a product. Returns false when the category does not exist. */
  async create(id: string, input: ProductInput) {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO products
       (id, categoryId, name, price, priceLabel, badge, art, image, symbol, detail, sourceUrl, isActive, managedBy)
       SELECT ?, id, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin' FROM categories WHERE name = ?`,
      [id, input.name, input.price, input.priceLabel, input.badge ?? null, input.art, input.image, input.symbol,
        input.detail, input.sourceUrl ?? null, input.isActive, input.category],
    )
    return result.affectedRows > 0
  },

  /** Updates the given fields and marks the product as admin-managed (the seed no longer overwrites it). */
  async update(id: string, input: Partial<ProductInput>) {
    const columns: Record<string, unknown> = {}
    for (const key of ['name', 'price', 'priceLabel', 'badge', 'art', 'image', 'symbol', 'detail', 'sourceUrl', 'isActive'] as const) {
      if (input[key] !== undefined) columns[key] = input[key]
    }
    const sets = Object.keys(columns).map((column) => `p.${column} = ?`)
    const values = Object.values(columns)
    if (input.category !== undefined) {
      sets.push('p.categoryId = (SELECT id FROM categories WHERE name = ?)')
      values.push(input.category)
    }
    sets.push("p.managedBy = 'admin'")
    const pool = await getMySQLPool()
    const [result] = await pool.query<ResultSetHeader>(
      `UPDATE products p SET ${sets.join(', ')} WHERE p.id = ?`,
      [...values, id],
    )
    return result.affectedRows > 0
  },
}
