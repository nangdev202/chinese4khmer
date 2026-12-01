import type { ResultSetHeader } from 'mysql2/promise'
import { getMySQLPool } from '../db.js'

export const supportTicketRepository = {
  async create(ticket: {
    name: string
    email: string
    subject: string
    message: string
  }): Promise<string> {
    const pool = await getMySQLPool()
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO support_tickets (name, email, subject, message)
       VALUES (?, ?, ?, ?)`,
      [ticket.name, ticket.email.toLowerCase(), ticket.subject, ticket.message],
    )
    return String(result.insertId)
  },
}
