import type { RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'

/**
 * Base service class with common utilities:
 * - Transaction support for atomic operations
 * - Audit logging for admin actions
 */
export class BaseService {
  /** Execute a function within a database transaction with automatic commit/rollback. */
  async transaction<T>(work: (connection: any) => Promise<T>): Promise<T> {
    const pool = await getMySQLPool()
    const connection = await pool.getConnection()
    try {
      const result = await work(connection)
      await connection.query('COMMIT')
      return result
    } catch (error) {
      await connection.query('ROLLBACK')
      throw error
    } finally {
      connection.release()
    }
  }

  /** Log an admin action to the admin_notes table for audit trail. */
  async auditAction(
    actorUserId: string,
    entityType: string,
    entityId: string,
    action: string,
    details?: string,
  ) {
    const pool = await getMySQLPool()
    await pool.query(
      'INSERT INTO admin_notes (entityType, entityId, authorId, body) VALUES (?, ?, ?, ?)',
      [entityType, entityId, actorUserId, `${action}: ${details || ''}`],
    )
  }
}