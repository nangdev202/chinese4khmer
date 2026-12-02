import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { iso } from '../utils/validation.js'

export type NoteEntity = 'order' | 'user'

export type AdminNote = {
  id: string
  body: string
  authorId?: string
  authorName: string
  createdAt: string
}

type NoteRow = RowDataPacket & {
  id: number
  body: string
  authorId: number | null
  authorName: string | null
  createdAt: Date | string
}

export const adminNoteRepository = {
  async list(entityType: NoteEntity, entityId: string): Promise<AdminNote[]> {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<NoteRow[]>(
      `SELECT n.id, n.body, n.authorId, u.name AS authorName, n.createdAt
       FROM admin_notes n LEFT JOIN users u ON u.id = n.authorId
       WHERE n.entityType = ? AND n.entityId = ? ORDER BY n.createdAt DESC, n.id DESC`,
      [entityType, entityId],
    )
    return rows.map((row) => ({
      id: String(row.id),
      body: row.body,
      authorId: row.authorId === null ? undefined : String(row.authorId),
      authorName: row.authorName ?? 'Former admin',
      createdAt: iso(row.createdAt)!,
    }))
  },

  async create(entityType: NoteEntity, entityId: string, authorId: string, body: string) {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO admin_notes (entityType, entityId, authorId, body) VALUES (?, ?, ?, ?)',
      [entityType, entityId, Number(authorId), body],
    )
    return String(result.insertId)
  },

  /** Deletes a note written by `authorId`. Returns false if it does not exist or belongs to someone else. */
  async remove(id: string, authorId: string) {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>(
      'DELETE FROM admin_notes WHERE id = ? AND authorId = ?',
      [Number(id), Number(authorId)],
    )
    return result.affectedRows > 0
  },

  /** Number of notes per entity, for list badges. */
  async counts(entityType: NoteEntity, entityIds: string[]) {
    if (!entityIds.length) return {} as Record<string, number>
    const pool = await getMySQLPool()
    const [rows] = await pool.query<(RowDataPacket & { entityId: string; total: number })[]>(
      'SELECT entityId, COUNT(*) AS total FROM admin_notes WHERE entityType = ? AND entityId IN (?) GROUP BY entityId',
      [entityType, entityIds],
    )
    return Object.fromEntries(rows.map((row) => [row.entityId, Number(row.total)])) as Record<string, number>
  },
}
