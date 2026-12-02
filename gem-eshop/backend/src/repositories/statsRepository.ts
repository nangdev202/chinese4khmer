import type { RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'

type Row = RowDataPacket & Record<string, unknown>

const num = (value: unknown) => Number(value ?? 0)

/** Formats a DATE value from MySQL as YYYY-MM-DD without shifting it through UTC. */
function dayKey(value: unknown) {
  if (value instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
  }
  return String(value).slice(0, 10)
}

/** Aggregates for the admin dashboard. Net sales are paid purchase orders less recorded USD refunds. */
export const statsRepository = {
  async dashboard(days: number) {
    const pool = await getMySQLPool()

    const [[totals]] = await pool.query<Row[]>(`
      SELECT
        COALESCE(SUM(CASE WHEN o.status = 'Paid' AND o.orderType = 'purchase' THEN o.total - COALESCE(r.refunded, 0) END), 0) AS revenueAll,
        COALESCE(SUM(CASE WHEN o.status = 'Paid' AND o.orderType = 'purchase' AND COALESCE(o.paidAt, o.createdAt) >= CURDATE() THEN o.total - COALESCE(r.refunded, 0) END), 0) AS revenueToday,
        COALESCE(SUM(CASE WHEN o.status = 'Paid' AND o.orderType = 'purchase' AND COALESCE(o.paidAt, o.createdAt) >= CURDATE() - INTERVAL 6 DAY THEN o.total - COALESCE(r.refunded, 0) END), 0) AS revenue7d,
        COALESCE(SUM(CASE WHEN o.status = 'Paid' AND o.orderType = 'purchase' AND COALESCE(o.paidAt, o.createdAt) >= CURDATE() - INTERVAL 29 DAY THEN o.total - COALESCE(r.refunded, 0) END), 0) AS revenue30d,
        COALESCE(SUM(o.orderType = 'purchase'), 0) AS ordersAll,
        COALESCE(SUM(o.orderType = 'purchase' AND o.createdAt >= CURDATE()), 0) AS ordersToday,
        COALESCE(SUM(o.orderType = 'purchase' AND o.status = 'Paid'), 0) AS paidOrders,
        COALESCE(SUM(o.orderType = 'purchase' AND o.status = 'Awaiting payment'), 0) AS awaitingOrders,
        COALESCE(SUM(o.orderType = 'purchase' AND o.status = 'Failed'), 0) AS failedOrders
      FROM orders o
      LEFT JOIN (
        SELECT orderId, SUM(amount) AS refunded
        FROM payment_refunds WHERE currency = 'USD' GROUP BY orderId
      ) r ON r.orderId = o.id
    `)

    const [daily] = await pool.query<Row[]>(
      `SELECT DATE(o.createdAt) AS day, COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN o.status = 'Paid' AND o.orderType = 'purchase'
                THEN o.total - COALESCE(r.refunded, 0) END), 0) AS revenue
       FROM orders o
       LEFT JOIN (
         SELECT orderId, SUM(amount) AS refunded
         FROM payment_refunds WHERE currency = 'USD' GROUP BY orderId
       ) r ON r.orderId = o.id
       WHERE o.orderType = 'purchase' AND o.createdAt >= CURDATE() - INTERVAL ? DAY
       GROUP BY DATE(o.createdAt) ORDER BY day`,
      [days - 1],
    )
    // Fill missing days so the chart has one bar per day.
    const byDay = new Map(daily.map((row) => [dayKey(row.day), row]))
    const series = Array.from({ length: days }, (_, index) => {
      const date = new Date()
      date.setHours(0, 0, 0, 0)
      date.setDate(date.getDate() - (days - 1 - index))
      const key = dayKey(date)
      const row = byDay.get(key)
      return { day: key, orders: num(row?.orders), revenue: num(row?.revenue) }
    })

    const [methods] = await pool.query<Row[]>(`
      SELECT COALESCE(o.paymentMethod, 'khqr') AS method, COUNT(*) AS orders,
             COALESCE(SUM(o.total - COALESCE(r.refunded, 0)), 0) AS revenue
      FROM orders o
      LEFT JOIN (
        SELECT orderId, SUM(amount) AS refunded
        FROM payment_refunds WHERE currency = 'USD' GROUP BY orderId
      ) r ON r.orderId = o.id
      WHERE o.status = 'Paid' AND o.orderType = 'purchase'
      GROUP BY COALESCE(o.paymentMethod, 'khqr') ORDER BY revenue DESC
    `)

    const [topProducts] = await pool.query<Row[]>(`
      SELECT oi.productId, COALESCE(MAX(p.name), MAX(oi.productName)) AS name,
             COUNT(*) AS sold, COALESCE(SUM(oi.unitPrice), 0) AS revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.orderId AND o.status = 'Paid'
      LEFT JOIN products p ON p.id = oi.productId
      GROUP BY oi.productId ORDER BY revenue DESC, sold DESC LIMIT 5
    `)

    const [[customers]] = await pool.query<Row[]>(`
      SELECT COUNT(*) AS total, COALESCE(SUM(createdAt >= CURDATE() - INTERVAL 29 DAY), 0) AS new30d
      FROM users
    `)

    const [[workload]] = await pool.query<Row[]>(`
      SELECT
        (SELECT COUNT(*) FROM support_tickets WHERE status <> 'Closed') AS openTickets,
        (SELECT COUNT(*) FROM digital_deliveries d
           JOIN order_items oi ON oi.id = d.orderItemId
           JOIN orders o ON o.id = oi.orderId
         WHERE o.status = 'Paid' AND d.status <> 'Delivered') AS pendingDeliveries,
        (SELECT COUNT(*) FROM notifications WHERE status = 'Failed') AS failedAlerts,
        (SELECT COUNT(*) FROM order_events WHERE type = 'payment.mismatch' AND createdAt >= CURDATE() - INTERVAL 29 DAY) AS paymentIssues
    `)

    return {
      revenue: {
        today: num(totals?.revenueToday),
        last7Days: num(totals?.revenue7d),
        last30Days: num(totals?.revenue30d),
        allTime: num(totals?.revenueAll),
      },
      orders: {
        total: num(totals?.ordersAll),
        today: num(totals?.ordersToday),
        paid: num(totals?.paidOrders),
        awaitingPayment: num(totals?.awaitingOrders),
        failed: num(totals?.failedOrders),
      },
      customers: { total: num(customers?.total), new30Days: num(customers?.new30d) },
      workload: {
        openTickets: num(workload?.openTickets),
        pendingDeliveries: num(workload?.pendingDeliveries),
        failedAlerts: num(workload?.failedAlerts),
        paymentIssues: num(workload?.paymentIssues),
      },
      series,
      paymentMethods: methods.map((row) => ({ method: String(row.method), orders: num(row.orders), revenue: num(row.revenue) })),
      topProducts: topProducts.map((row) => ({
        productId: String(row.productId),
        name: String(row.name),
        sold: num(row.sold),
        revenue: num(row.revenue),
      })),
    }
  },

  async salesBalance() {
    const pool = await getMySQLPool()
    const [[row]] = await pool.query<Row[]>(`
      SELECT COALESCE(SUM(o.total - COALESCE(r.refunded, 0)), 0) AS balance
      FROM orders o
      LEFT JOIN (
        SELECT orderId, SUM(amount) AS refunded
        FROM payment_refunds WHERE currency = 'USD' GROUP BY orderId
      ) r ON r.orderId = o.id
      WHERE o.status = 'Paid' AND o.orderType = 'purchase'
    `)
    return { amount: num(row?.balance), currency: 'USD' as const }
  },
}
