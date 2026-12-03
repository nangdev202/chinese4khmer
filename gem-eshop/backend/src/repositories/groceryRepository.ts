import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'

export type SupplierInput = {
  name: string
  contactName?: string
  phone?: string
  email?: string
  address?: string
  status: 'active' | 'inactive'
}

export type ExpenseInput = {
  categoryId: number
  amount: number
  currency: 'USD' | 'KHR'
  exchangeRate: number
  description: string
  expenseDate: string
  paymentMethod: string
  reference?: string
}

async function query<T extends RowDataPacket[] | ResultSetHeader>(sql: string, values: unknown[] = []) {
  const pool = await getMySQLPool()
  const [rows] = await pool.query(sql, values)
  return rows as T
}

export const groceryRepository = {
  async suppliers(q = '') {
    const pool = await getMySQLPool()
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT s.*, COUNT(po.id) AS purchaseCount,
        COALESCE(SUM(po.total - po.paidAmount), 0) AS outstanding
       FROM suppliers s
       LEFT JOIN purchase_orders po ON po.supplierId = s.id
       WHERE s.name LIKE ? OR s.phone LIKE ? OR s.email LIKE ?
       GROUP BY s.id
       ORDER BY s.name`,
      [`%${q}%`, `%${q}%`, `%${q}%`],
    )
    return rows
  },

  async createSupplier(input: SupplierInput) {
    const result = await query<ResultSetHeader>(
      `INSERT INTO suppliers (name, contactName, phone, email, address, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [input.name, input.contactName || null, input.phone || null, input.email || null, input.address || null, input.status],
    )
    return this.supplier(result.insertId)
  },

  async updateSupplier(id: number, input: SupplierInput) {
    await query<ResultSetHeader>(
      `UPDATE suppliers SET name=?, contactName=?, phone=?, email=?, address=?, status=? WHERE id=?`,
      [input.name, input.contactName || null, input.phone || null, input.email || null, input.address || null, input.status, id],
    )
    return this.supplier(id)
  },

  async supplier(id: number) {
    const rows = await query<RowDataPacket[]>('SELECT * FROM suppliers WHERE id=?', [id])
    return rows[0] || null
  },

  async expenseCategories() {
    return query<RowDataPacket[]>('SELECT * FROM expense_categories ORDER BY name')
  },

  async expenses(from?: string, to?: string) {
    let sql = `SELECT e.*, c.name AS categoryName, u.name AS createdByName
      FROM expenses e
      JOIN expense_categories c ON c.id=e.categoryId
      LEFT JOIN users u ON u.id=e.createdBy`
    const values: unknown[] = []
    if (from && to) {
      sql += ' WHERE e.expenseDate BETWEEN ? AND ?'
      values.push(from, to)
    }
    sql += ' ORDER BY e.expenseDate DESC, e.id DESC'
    return query<RowDataPacket[]>(sql, values)
  },

  async createExpense(input: ExpenseInput, actorId: number) {
    const result = await query<ResultSetHeader>(
      `INSERT INTO expenses
       (categoryId, amount, currency, exchangeRate, description, expenseDate, paymentMethod, reference, createdBy)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [input.categoryId, input.amount, input.currency, input.exchangeRate, input.description,
        input.expenseDate, input.paymentMethod, input.reference || null, actorId],
    )
    const rows = await query<RowDataPacket[]>(
      `SELECT e.*, c.name AS categoryName FROM expenses e
       JOIN expense_categories c ON c.id=e.categoryId WHERE e.id=?`,
      [result.insertId],
    )
    return rows[0]
  },
}
