import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../db.js'
import type { PublicUser } from '../types/auth.js'

type UserRow = RowDataPacket & {
  id: number
  name: string
  email: string
  passwordHash?: string | null
  isAdmin: boolean | number
}

type UserRecord = PublicUser & { passwordHash: string }

function parseUserId(id: string): number | undefined {
  if (!/^[1-9]\d*$/.test(id)) return undefined
  const parsed = Number(id)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

function toPublicUser(user: UserRow): PublicUser {
  return {
    id: String(user.id),
    name: user.name,
    email: user.email,
    isAdmin: Boolean(user.isAdmin),
  }
}

export const userRepository = {
  async create(name: string, email: string, passwordHash: string): Promise<PublicUser> {
    const connection = await getMySQLPool()
    const [result] = await connection.execute<ResultSetHeader>(
      'INSERT INTO users (name, email, passwordHash, isAdmin) VALUES (?, ?, ?, FALSE)',
      [name, email, passwordHash],
    )
    const [rows] = await connection.execute<UserRow[]>(
      'SELECT id, name, email, isAdmin FROM users WHERE id = ?',
      [result.insertId],
    )
    const user = rows[0]
    if (!user) throw new Error('Created user could not be loaded')
    return toPublicUser(user)
  },

  async findByEmail(email: string): Promise<UserRecord | undefined> {
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<UserRow[]>(
      'SELECT id, name, email, passwordHash, isAdmin FROM users WHERE email = ?',
      [email],
    )
    const user = rows[0]
    if (!user?.passwordHash) return undefined
    return { ...toPublicUser(user), passwordHash: user.passwordHash }
  },

  async findByEmailAddress(email: string): Promise<PublicUser | undefined> {
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<UserRow[]>(
      'SELECT id, name, email, isAdmin FROM users WHERE email = ?',
      [email],
    )
    return rows[0] ? toPublicUser(rows[0]) : undefined
  },

  async findByTelegramId(telegramId: string): Promise<PublicUser | undefined> {
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<UserRow[]>(
      'SELECT id, name, email, isAdmin FROM users WHERE telegramId = ?',
      [telegramId],
    )
    return rows[0] ? toPublicUser(rows[0]) : undefined
  },

  async createTelegram(name: string, email: string, telegramId: string): Promise<PublicUser> {
    const connection = await getMySQLPool()
    const [result] = await connection.execute<ResultSetHeader>(
      'INSERT INTO users (name, email, passwordHash, telegramId, isAdmin) VALUES (?, ?, NULL, ?, FALSE)',
      [name, email, telegramId],
    )
    const [rows] = await connection.execute<UserRow[]>(
      'SELECT id, name, email, isAdmin FROM users WHERE id = ?',
      [result.insertId],
    )
    const user = rows[0]
    if (!user) throw new Error('Created Telegram user could not be loaded')
    return toPublicUser(user)
  },

  async findById(id: string): Promise<PublicUser | undefined> {
    const numericId = parseUserId(id)
    if (!numericId) return undefined
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<UserRow[]>(
      'SELECT id, name, email, isAdmin FROM users WHERE id = ?',
      [numericId],
    )
    return rows[0] ? toPublicUser(rows[0]) : undefined
  },

  async updateProfile(id: string, name: string, email: string): Promise<PublicUser | undefined> {
    const numericId = parseUserId(id)
    if (!numericId) return undefined
    const connection = await getMySQLPool()
    await connection.execute<ResultSetHeader>(
      'UPDATE users SET name = ?, email = ? WHERE id = ?',
      [name, email, numericId],
    )
    return this.findById(id)
  },

  async isAdmin(id: string): Promise<boolean> {
    const numericId = parseUserId(id)
    if (!numericId) return false
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<UserRow[]>(
      'SELECT id, name, email, isAdmin FROM users WHERE id = ?',
      [numericId],
    )
    return Boolean(rows[0]?.isAdmin)
  },
}
