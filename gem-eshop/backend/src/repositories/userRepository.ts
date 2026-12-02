import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import type { PublicUser } from '../types/auth.js'
import { iso, orderBy, pageWindow, type PageRequest, type Paged } from '../utils/validation.js'

export type UserStatus = 'active' | 'suspended'

/** A user as listed in the admin panel, with order totals. */
export type AdminUser = PublicUser & {
  status: UserStatus
  telegramLinked: boolean
  hasPassword: boolean
  orderCount: number
  paidTotal: number
  lastOrderAt?: string
  lastLoginAt?: string
  createdAt: string
}

type AdminUserRow = RowDataPacket & {
  id: number
  name: string
  email: string
  isAdmin: number | boolean
  status: string
  telegramId: string | null
  hasPassword: number
  orderCount: number | string
  paidTotal: number | string | null
  lastOrderAt: Date | string | null
  lastLoginAt: Date | string | null
  createdAt: Date | string
}

const ADMIN_USER_SELECT = `
  SELECT u.id, u.name, u.email, u.isAdmin, u.status, u.telegramId, u.passwordHash IS NOT NULL AS hasPassword,
         u.lastLoginAt, u.createdAt,
         COUNT(CASE WHEN o.orderType = 'purchase' THEN o.id END) AS orderCount,
         COALESCE(SUM(CASE WHEN o.status = 'Paid' AND o.orderType = 'purchase'
           THEN o.total - COALESCE(r.refunded, 0) END), 0) AS paidTotal,
         MAX(CASE WHEN o.orderType = 'purchase' THEN o.createdAt END) AS lastOrderAt
  FROM users u
  LEFT JOIN orders o ON o.userId = u.id
  LEFT JOIN (
    SELECT orderId, SUM(amount) AS refunded
    FROM payment_refunds WHERE currency = 'USD' GROUP BY orderId
  ) r ON r.orderId = o.id
`

function toAdminUser(row: AdminUserRow): AdminUser {
  return {
    id: String(row.id),
    name: row.name,
    email: row.email,
    isAdmin: Boolean(row.isAdmin),
    status: row.status === 'suspended' ? 'suspended' : 'active',
    telegramLinked: Boolean(row.telegramId),
    hasPassword: Boolean(row.hasPassword),
    orderCount: Number(row.orderCount),
    paidTotal: Number(row.paidTotal ?? 0),
    lastOrderAt: iso(row.lastOrderAt),
    lastLoginAt: iso(row.lastLoginAt),
    createdAt: iso(row.createdAt)!,
  }
}

type UserRow = RowDataPacket & {
  id: number
  name: string
  email: string
  phone?: string | null
  street?: string | null
  city?: string | null
  postalCode?: string | null
  country?: string | null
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
    phone: user.phone ?? undefined,
    street: user.street ?? undefined,
    city: user.city ?? undefined,
    postalCode: user.postalCode ?? undefined,
    country: user.country ?? undefined,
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
      'SELECT id, name, email, phone, street, city, postalCode, country, isAdmin FROM users WHERE id = ?',
      [numericId],
    )
    return rows[0] ? toPublicUser(rows[0]) : undefined
  },

  async updateProfile(
    id: string,
    profile: Pick<PublicUser, 'name' | 'email'> & Partial<Pick<PublicUser, 'phone' | 'street' | 'city' | 'postalCode' | 'country'>>,
  ): Promise<PublicUser | undefined> {
    const numericId = parseUserId(id)
    if (!numericId) return undefined
    const connection = await getMySQLPool()
    await connection.execute<ResultSetHeader>(
      `UPDATE users
       SET name = ?, email = ?, phone = COALESCE(?, phone), street = COALESCE(?, street),
           city = COALESCE(?, city), postalCode = COALESCE(?, postalCode), country = COALESCE(?, country)
       WHERE id = ?`,
      [
        profile.name,
        profile.email.toLowerCase(),
        profile.phone ?? null,
        profile.street ?? null,
        profile.city ?? null,
        profile.postalCode ?? null,
        profile.country ?? null,
        numericId,
      ],
    )
    return this.findById(id)
  },

  async isAdmin(id: string): Promise<boolean> {
    const numericId = parseUserId(id)
    if (!numericId) return false
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<UserRow[]>(
      "SELECT id, name, email, isAdmin FROM users WHERE id = ? AND status = 'active'",
      [numericId],
    )
    return Boolean(rows[0]?.isAdmin)
  },

  /** 'active', 'suspended', or undefined when the user does not exist. */
  async status(id: string): Promise<UserStatus | undefined> {
    const numericId = parseUserId(id)
    if (!numericId) return undefined
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<(RowDataPacket & { status: string })[]>(
      'SELECT status FROM users WHERE id = ?',
      [numericId],
    )
    if (!rows[0]) return undefined
    return rows[0].status === 'suspended' ? 'suspended' : 'active'
  },

  async touchLogin(id: string) {
    const numericId = parseUserId(id)
    if (!numericId) return
    const connection = await getMySQLPool()
    await connection.execute('UPDATE users SET lastLoginAt = NOW() WHERE id = ?', [numericId])
  },

  /** Password hash (null for Telegram-only accounts) and whether Telegram is linked. */
  async credentials(id: string) {
    const numericId = parseUserId(id)
    if (!numericId) return undefined
    const connection = await getMySQLPool()
    const [rows] = await connection.execute<(RowDataPacket & { passwordHash: string | null; telegramId: string | null })[]>(
      'SELECT passwordHash, telegramId FROM users WHERE id = ?',
      [numericId],
    )
    return rows[0] ? { passwordHash: rows[0].passwordHash, telegramLinked: Boolean(rows[0].telegramId) } : undefined
  },

  async setPassword(id: string, passwordHash: string) {
    const numericId = parseUserId(id)
    if (!numericId) return
    const connection = await getMySQLPool()
    await connection.execute('UPDATE users SET passwordHash = ? WHERE id = ?', [passwordHash, numericId])
  },

  async search(filter: PageRequest & { q?: string; role?: 'admin' | 'customer'; status?: UserStatus }): Promise<Paged<AdminUser>> {
    const conditions: string[] = []
    const values: (string | number)[] = []
    if (filter.q) {
      conditions.push('(u.name LIKE ? OR u.email LIKE ? OR u.id = ?)')
      values.push(`%${filter.q}%`, `%${filter.q}%`, /^\d+$/.test(filter.q) ? Number(filter.q) : 0)
    }
    if (filter.role) conditions.push(filter.role === 'admin' ? 'u.isAdmin = TRUE' : 'u.isAdmin = FALSE')
    if (filter.status) {
      conditions.push('u.status = ?')
      values.push(filter.status)
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const { limit, offset } = pageWindow(filter)
    const connection = await getMySQLPool()
    const [rows] = await connection.query<AdminUserRow[]>(
      `${ADMIN_USER_SELECT} ${where} GROUP BY u.id ${orderBy(filter.sort, { createdAt: 'u.createdAt', name: 'u.name', orderCount: 'orderCount', paidTotal: 'paidTotal', lastOrderAt: 'lastOrderAt' }, 'u.createdAt DESC, u.id DESC', 'u.id DESC')} LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    )
    const [count] = await connection.query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM users u ${where}`,
      values,
    )
    return { items: rows.map(toAdminUser), total: Number(count[0]?.total ?? 0), page: filter.page, pageSize: filter.pageSize }
  },

  async findAdminView(id: string) {
    const numericId = parseUserId(id)
    if (!numericId) return undefined
    const connection = await getMySQLPool()
    const [rows] = await connection.query<AdminUserRow[]>(`${ADMIN_USER_SELECT} WHERE u.id = ? GROUP BY u.id`, [numericId])
    return rows[0] ? toAdminUser(rows[0]) : undefined
  },

  async updateAccess(id: string, changes: { isAdmin?: boolean; status?: UserStatus }) {
    const numericId = parseUserId(id)
    if (!numericId) return false
    const sets: string[] = []
    const values: (string | number | boolean)[] = []
    if (changes.isAdmin !== undefined) {
      sets.push('isAdmin = ?')
      values.push(changes.isAdmin)
    }
    if (changes.status !== undefined) {
      sets.push('status = ?')
      values.push(changes.status)
    }
    if (!sets.length) return true
    const connection = await getMySQLPool()
    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE users SET ${sets.join(', ')} WHERE id = ?`,
      [...values, numericId],
    )
    return result.affectedRows > 0
  },

  async countAdmins() {
    const connection = await getMySQLPool()
    const [rows] = await connection.query<(RowDataPacket & { total: number })[]>(
      "SELECT COUNT(*) AS total FROM users WHERE isAdmin = TRUE AND status = 'active'",
    )
    return Number(rows[0]?.total ?? 0)
  },
}
