import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'

type WishlistRow = RowDataPacket & {
  productId: string
  productName: string
}

function parseUserId(id: number): number | undefined {
  return Number.isSafeInteger(id) && id > 0 ? id : undefined
}

export const wishlistRepository = {
  async getUserWishlist(userId: number): Promise<WishlistRow[]> {
    const numericUserId = parseUserId(userId)
    if (!numericUserId) return []
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<WishlistRow[]>(
      'SELECT productId, productName FROM wishlist_items WHERE userId = ? ORDER BY createdAt DESC',
      [numericUserId],
    )
    return rows
  },

  async addProduct(userId: number, productId: string, productName: string) {
    const numericUserId = parseUserId(userId)
    if (!numericUserId) return
    const connection = await getMySQLPool()
    await connection.execute<ResultSetHeader>(
      `INSERT INTO wishlist_items (userId, productId, productName) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE productName = VALUES(productName)`,
      [numericUserId, productId, productName],
    )
  },

  async removeProduct(userId: number, productId: string) {
    const numericUserId = parseUserId(userId)
    if (!numericUserId) return
    const connection = await getMySQLPool()
    await connection.execute(
      'DELETE FROM wishlist_items WHERE userId = ? AND productId = ?',
      [numericUserId, productId],
    )
  },
}
