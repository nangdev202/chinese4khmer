import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { iso, pageWindow, type PageRequest, type Paged } from '../utils/validation.js'

/** Open: waiting for staff. Answered: staff replied, waiting for the customer. Closed: resolved. */
export type TicketStatus = 'Open' | 'Answered' | 'Closed'

export type SupportTicket = {
  id: string
  userId?: string
  orderId?: string
  name: string
  email: string
  subject: string
  status: TicketStatus
  replies: number
  createdAt: string
  updatedAt: string
  lastReplyAt?: string
}

export type SupportMessage = {
  id: string
  author: 'customer' | 'staff'
  authorName: string
  body: string
  createdAt: string
}

type TicketRow = RowDataPacket & {
  id: number
  userId: number | null
  orderId: number | null
  name: string
  email: string
  subject: string
  message: string
  status: string
  replies: number | string
  createdAt: Date | string
  updatedAt: Date | string
  lastReplyAt: Date | string | null
}

type MessageRow = RowDataPacket & {
  id: number
  isStaff: number | boolean
  authorName: string | null
  body: string
  createdAt: Date | string
}

function toStatus(status: string): TicketStatus {
  return status === 'Answered' || status === 'Closed' ? status : 'Open'
}

function toTicket(row: TicketRow): SupportTicket {
  return {
    id: String(row.id),
    userId: row.userId === null ? undefined : String(row.userId),
    orderId: row.orderId === null ? undefined : String(row.orderId),
    name: row.name,
    email: row.email,
    subject: row.subject,
    status: toStatus(row.status),
    replies: Number(row.replies ?? 0),
    createdAt: iso(row.createdAt)!,
    updatedAt: iso(row.updatedAt)!,
    lastReplyAt: iso(row.lastReplyAt),
  }
}

const SELECT = `
  SELECT t.*, (SELECT COUNT(*) FROM support_messages m WHERE m.ticketId = t.id) AS replies
  FROM support_tickets t
`

export const supportTicketRepository = {
  async create(ticket: {
    userId?: string
    orderId?: string
    name: string
    email: string
    subject: string
    message: string
  }): Promise<string> {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO support_tickets (userId, orderId, name, email, subject, message, lastReplyAt)
       VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      [
        ticket.userId ? Number(ticket.userId) : null,
        ticket.orderId ? Number(ticket.orderId) : null,
        ticket.name,
        ticket.email.toLowerCase(),
        ticket.subject,
        ticket.message,
      ],
    )
    return String(result.insertId)
  },

  async listByUser(userId: string): Promise<SupportTicket[]> {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<TicketRow[]>(
      `${SELECT} WHERE t.userId = ? ORDER BY COALESCE(t.lastReplyAt, t.createdAt) DESC, t.id DESC LIMIT 200`,
      [Number(userId)],
    )
    return rows.map(toTicket)
  },

  async search(filter: PageRequest & { status?: TicketStatus; q?: string }): Promise<Paged<SupportTicket>> {
    const conditions: string[] = []
    const values: (string | number)[] = []
    if (filter.status) {
      conditions.push('t.status = ?')
      values.push(filter.status)
    }
    if (filter.q) {
      conditions.push('(t.subject LIKE ? OR t.email LIKE ? OR t.name LIKE ? OR t.id = ?)')
      values.push(`%${filter.q}%`, `%${filter.q}%`, `%${filter.q}%`, /^\d+$/.test(filter.q) ? Number(filter.q) : 0)
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const { limit, offset } = pageWindow(filter)
    const pool = await getMySQLPool()
    // Tickets waiting on staff come first, then by latest activity.
    const [rows] = await pool.query<TicketRow[]>(
      `${SELECT} ${where}
       ORDER BY FIELD(t.status, 'Open', 'Answered', 'Closed'), COALESCE(t.lastReplyAt, t.createdAt) DESC, t.id DESC
       LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    )
    const [count] = await pool.query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM support_tickets t ${where}`,
      values,
    )
    return { items: rows.map(toTicket), total: Number(count[0]?.total ?? 0), page: filter.page, pageSize: filter.pageSize }
  },

  /** The ticket and its full conversation (the opening message first). */
  async findThread(ticketId: string) {
    const pool = await getMySQLPool()
    const [rows] = await pool.query<TicketRow[]>(`${SELECT} WHERE t.id = ?`, [Number(ticketId)])
    const row = rows[0]
    if (!row) return undefined
    const [messages] = await pool.query<MessageRow[]>(
      `SELECT m.id, m.isStaff, u.name AS authorName, m.body, m.createdAt
       FROM support_messages m LEFT JOIN users u ON u.id = m.userId
       WHERE m.ticketId = ? ORDER BY m.createdAt, m.id`,
      [row.id],
    )
    const thread: SupportMessage[] = [
      { id: `t${row.id}`, author: 'customer', authorName: row.name, body: row.message, createdAt: iso(row.createdAt)! },
      ...messages.map((message) => ({
        id: String(message.id),
        author: message.isStaff ? 'staff' as const : 'customer' as const,
        authorName: message.isStaff ? 'GEMCambo support' : message.authorName ?? row.name,
        body: message.body,
        createdAt: iso(message.createdAt)!,
      })),
    ]
    return { ticket: toTicket(row), messages: thread }
  },

  /** Adds a reply; a staff reply marks the ticket Answered, a customer reply reopens it. */
  async reply(ticketId: string, reply: { userId: string; isStaff: boolean; body: string }) {
    const pool = await getMySQLPool()
    await pool.execute(
      'INSERT INTO support_messages (ticketId, userId, isStaff, body) VALUES (?, ?, ?, ?)',
      [Number(ticketId), Number(reply.userId), reply.isStaff, reply.body],
    )
    await pool.execute(
      'UPDATE support_tickets SET status = ?, lastReplyAt = NOW() WHERE id = ?',
      [reply.isStaff ? 'Answered' : 'Open', Number(ticketId)],
    )
  },

  async setStatus(ticketId: string, status: TicketStatus) {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE support_tickets SET status = ? WHERE id = ?',
      [status, Number(ticketId)],
    )
    return result.affectedRows > 0
  },
}
