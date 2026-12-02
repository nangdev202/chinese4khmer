import type { RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'

export const storeSettingsRepository = {
  async all() {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<(RowDataPacket & { settingKey: string; value: string; updatedAt: Date | string })[]>(
      'SELECT settingKey, value, updatedAt FROM store_settings',
    )
    return rows
  },

  async save(values: Record<string, string>, userId: string) {
    const pool = await getMySQLPool()
    for (const [key, value] of Object.entries(values)) {
      await pool.execute(
        `INSERT INTO store_settings (settingKey, value, updatedBy) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE value = VALUES(value), updatedBy = VALUES(updatedBy)`,
        [key, value, Number(userId)],
      )
    }
  },
}
