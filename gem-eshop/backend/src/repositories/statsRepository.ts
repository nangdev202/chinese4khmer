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

/** Aggregates for the admin dashboard. Revenue counts paid orders only, in USD. */
export const statsRepository = {
  async dashboard(days: number) {
    const pool = await getMySQLPool()

    const [[totals]] = await pool.query<Row[]>(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'Paid' THEN total END), 0) AS revenueAll,
        COALESCE(SUM(CASE WHEN status = 'Paid' AND COALESCE(paidAt, createdAt) >= CURDATE() THEN total END), 0) AS revenueToday,
        COALESCE(SUM(CASE WHEN status = 'Paid' AND COALESCE(paidAt, createdAt) >= CURDATE() - INTERVAL 6 DAY THEN total END), 0) AS revenue7d,
        COALESCE(SUM(CASE WHEN status = 'Paid' AND COALESCE(paidAt, createdAt) >= CURDATE() - INTERVAL 29 DAY THEN total END), 0) AS revenue30d,
        COUNT(*) AS ordersAll,
        COALESCE(SUM(createdAt >= CURDATE()), 0) AS ordersToday,
        COALESCE(SUM(status = 'Paid'), 0) AS paidOrders,
        COALESCE(SUM(status = 'Awaiting payment'), 0) AS awaitingOrders,
        COALESCE(SUM(status = 'Failed'), 0) AS failedOrders
      FROM orders
    `)

    const [daily] = await pool.query<Row[]>(
      `SELECT DATE(createdAt) AS day, COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN status = 'Paid' THEN total END), 0) AS revenue
       FROM orders WHERE createdAt >= CURDATE() - INTERVAL ? DAY
       GROUP BY DATE(createdAt) ORDER BY day`,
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
      SELECT COALESCE(paymentMethod, 'khqr') AS method, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
      FROM orders WHERE status = 'Paid' GROUP BY COALESCE(paymentMethod, 'khqr') ORDER BY revenue DESC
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
}
