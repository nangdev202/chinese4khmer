import type { Pool, RowDataPacket } from 'mysql2/promise'
import { getMySQLPool } from '../database/pool.js'
import { iso } from '../utils/validation.js'

type Row = RowDataPacket & Record<string, unknown>

export type ReportGroup = 'day' | 'week' | 'month'

const num = (value: unknown) => Number(value ?? 0)
const money = (value: unknown) => Math.round(num(value) * 100) / 100

/**
 * The date an order counts on: paid orders on the day they were paid (that is when the money
 * arrived), everything else on the day it was placed.
 */
const ORDER_DATE = `(CASE WHEN o.status = 'Paid' THEN COALESCE(o.paidAt, o.createdAt) ELSE o.createdAt END)`
const IN_RANGE = `${ORDER_DATE} >= ? AND ${ORDER_DATE} < ?`
const REFUNDS = `LEFT JOIN (
  SELECT orderId, SUM(amount) AS refunded FROM payment_refunds WHERE currency = 'USD' GROUP BY orderId
) r ON r.orderId = o.id`

const BUCKET: Record<ReportGroup, string> = {
  day: `DATE_FORMAT(${ORDER_DATE}, '%Y-%m-%d')`,
  // Weeks start on Monday.
  week: `DATE_FORMAT(DATE(${ORDER_DATE}) - INTERVAL WEEKDAY(${ORDER_DATE}) DAY, '%Y-%m-%d')`,
  month: `DATE_FORMAT(${ORDER_DATE}, '%Y-%m-01')`,
}

const pad = (n: number) => String(n).padStart(2, '0')
const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

function parseDay(day: string) {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}

function addDays(day: string, days: number) {
  const date = parseDay(day)
  date.setDate(date.getDate() + days)
  return dateKey(date)
}

/** Inclusive day count between two YYYY-MM-DD dates. */
export function daySpan(from: string, to: string) {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000) + 1
}

/** Every bucket key from `from` to `to`, so empty days/weeks/months still show as zero. */
function bucketKeys(from: string, to: string, group: ReportGroup) {
  const start = parseDay(from)
  if (group === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  if (group === 'month') start.setDate(1)
  const end = parseDay(to)
  const keys: string[] = []
  for (const cursor = start; cursor <= end;) {
    keys.push(dateKey(cursor))
    if (group === 'day') cursor.setDate(cursor.getDate() + 1)
    else if (group === 'week') cursor.setDate(cursor.getDate() + 7)
    else cursor.setMonth(cursor.getMonth() + 1)
  }
  return keys
}

/** Headline figures for one date window (used for the report and the period before it). */
async function totals(pool: Pool, start: string, end: string) {
  const [[orders]] = await pool.query<Row[]>(
    `SELECT COUNT(*) AS orders,
            COALESCE(SUM(o.status = 'Paid'), 0) AS paidOrders,
            COALESCE(SUM(o.status = 'Awaiting payment'), 0) AS awaitingOrders,
            COALESCE(SUM(o.status = 'Failed'), 0) AS failedOrders,
            COALESCE(SUM(CASE WHEN o.status = 'Paid' THEN o.total END), 0) AS collected,
            COALESCE(SUM(CASE WHEN o.status = 'Paid' THEN COALESCE(r.refunded, 0) END), 0) AS refunds,
            COALESCE(SUM(CASE WHEN o.status = 'Paid' THEN COALESCE(o.discountTotal, 0) END), 0) AS codeDiscounts,
            COUNT(DISTINCT CASE WHEN o.status = 'Paid' THEN o.userId END) AS customers
     FROM orders o ${REFUNDS}
     WHERE o.orderType = 'purchase' AND ${IN_RANGE}`,
    [start, end, start, end],
  )
  const [[items]] = await pool.query<Row[]>(
    `SELECT COUNT(*) AS itemsSold,
            COALESCE(SUM(COALESCE(oi.listPrice, oi.unitPrice)), 0) AS listTotal,
            COALESCE(SUM(GREATEST(COALESCE(oi.listPrice, oi.unitPrice) - oi.unitPrice, 0)), 0) AS saleDiscounts
     FROM order_items oi JOIN orders o ON o.id = oi.orderId
     WHERE o.status = 'Paid' AND o.orderType = 'purchase' AND ${IN_RANGE}`,
    [start, end, start, end],
  )
  const [[topups]] = await pool.query<Row[]>(
    `SELECT COUNT(*) AS count, COALESCE(SUM(o.total), 0) AS amount
     FROM orders o WHERE o.orderType = 'wallet_topup' AND o.status = 'Paid' AND ${IN_RANGE}`,
    [start, end, start, end],
  )
  const [[signups]] = await pool.query<Row[]>(
    'SELECT COUNT(*) AS count FROM users WHERE createdAt >= ? AND createdAt < ?',
    [start, end],
  )

  const paidOrders = num(orders.paidOrders)
  const netSales = money(num(orders.collected) - num(orders.refunds))
  const saleDiscounts = money(items.saleDiscounts)
  const codeDiscounts = money(orders.codeDiscounts)
  return {
    /** Item prices before any sale or code (paid orders). */
    grossSales: money(items.listTotal),
    saleDiscounts,
    codeDiscounts,
    discounts: money(saleDiscounts + codeDiscounts),
    refunds: money(orders.refunds),
    /** What was actually kept: paid totals less USD refunds. */
    netSales,
    orders: num(orders.orders),
    paidOrders,
    awaitingOrders: num(orders.awaitingOrders),
    failedOrders: num(orders.failedOrders),
    averageOrder: paidOrders ? money(netSales / paidOrders) : 0,
    itemsSold: num(items.itemsSold),
    customers: num(orders.customers),
    newCustomers: num(signups.count),
    walletTopups: num(topups.count),
    walletTopupAmount: money(topups.amount),
  }
}

export type ReportTotals = Awaited<ReturnType<typeof totals>>

/** Sales report for an inclusive date range (YYYY-MM-DD, server-local days). */
export const reportRepository = {
  async sales({ from, to, group }: { from: string; to: string; group: ReportGroup }) {
    const pool = await getMySQLPool()
    const start = `${from} 00:00:00`
    const end = `${addDays(to, 1)} 00:00:00`
    const span = daySpan(from, to)
    const previousFrom = addDays(from, -span)
    const previousTo = addDays(from, -1)
    const range = [start, end, start, end]

    const [current, previous] = await Promise.all([
      totals(pool, start, end),
      totals(pool, `${previousFrom} 00:00:00`, start),
    ])

    const bucket = BUCKET[group]
    const [orderBuckets] = await pool.query<Row[]>(
      `SELECT ${bucket} AS period, COUNT(*) AS orders, COALESCE(SUM(o.status = 'Paid'), 0) AS paidOrders,
              COALESCE(SUM(CASE WHEN o.status = 'Paid' THEN o.total - COALESCE(r.refunded, 0) END), 0) AS netSales,
              COALESCE(SUM(CASE WHEN o.status = 'Paid' THEN COALESCE(o.discountTotal, 0) END), 0) AS codeDiscounts
       FROM orders o ${REFUNDS}
       WHERE o.orderType = 'purchase' AND ${IN_RANGE}
       GROUP BY period`,
      range,
    )
    const [itemBuckets] = await pool.query<Row[]>(
      `SELECT ${bucket} AS period, COUNT(*) AS itemsSold,
              COALESCE(SUM(GREATEST(COALESCE(oi.listPrice, oi.unitPrice) - oi.unitPrice, 0)), 0) AS saleDiscounts
       FROM order_items oi JOIN orders o ON o.id = oi.orderId
       WHERE o.status = 'Paid' AND o.orderType = 'purchase' AND ${IN_RANGE}
       GROUP BY period`,
      range,
    )
    const ordersBy = new Map(orderBuckets.map((row) => [String(row.period), row]))
    const itemsBy = new Map(itemBuckets.map((row) => [String(row.period), row]))
    const series = bucketKeys(from, to, group).map((period) => {
      const o = ordersBy.get(period)
      const i = itemsBy.get(period)
      return {
        period,
        orders: num(o?.orders),
        paidOrders: num(o?.paidOrders),
        netSales: money(o?.netSales),
        discounts: money(num(o?.codeDiscounts) + num(i?.saleDiscounts)),
        itemsSold: num(i?.itemsSold),
      }
    })

    const [methods] = await pool.query<Row[]>(
      `SELECT COALESCE(o.paymentMethod, 'khqr') AS method, COUNT(*) AS orders,
              COALESCE(SUM(o.total - COALESCE(r.refunded, 0)), 0) AS netSales
       FROM orders o ${REFUNDS}
       WHERE o.orderType = 'purchase' AND o.status = 'Paid' AND ${IN_RANGE}
       GROUP BY method ORDER BY netSales DESC`,
      range,
    )

    const [categories] = await pool.query<Row[]>(
      `SELECT COALESCE(c.name, 'Other') AS category, COUNT(*) AS itemsSold, COALESCE(SUM(oi.unitPrice), 0) AS sales
       FROM order_items oi
       JOIN orders o ON o.id = oi.orderId
       LEFT JOIN products p ON p.id = oi.productId
       LEFT JOIN categories c ON c.id = p.categoryId
       WHERE o.status = 'Paid' AND o.orderType = 'purchase' AND ${IN_RANGE}
       GROUP BY category ORDER BY sales DESC`,
      range,
    )

    const [products] = await pool.query<Row[]>(
      `SELECT oi.productId, COALESCE(MAX(p.name), MAX(oi.productName)) AS name, COALESCE(MAX(c.name), 'Other') AS category,
              COUNT(*) AS itemsSold, COALESCE(SUM(oi.unitPrice), 0) AS sales
       FROM order_items oi
       JOIN orders o ON o.id = oi.orderId
       LEFT JOIN products p ON p.id = oi.productId
       LEFT JOIN categories c ON c.id = p.categoryId
       WHERE o.status = 'Paid' AND o.orderType = 'purchase' AND ${IN_RANGE}
       GROUP BY oi.productId ORDER BY sales DESC, itemsSold DESC LIMIT 15`,
      range,
    )

    // Cart discounts (codes and minimum-order sales) and item sales, per promotion.
    const [cartPromotions] = await pool.query<Row[]>(
      `SELECT pr.id, COALESCE(NULLIF(pr.name, ''), pr.code, 'Promotion') AS name, pr.code, pr.kind,
              COUNT(*) AS uses, COALESCE(SUM(rd.amount), 0) AS discount
       FROM promotion_redemptions rd
       JOIN orders o ON o.id = rd.orderId
       JOIN promotions pr ON pr.id = rd.promotionId
       WHERE o.status = 'Paid' AND ${IN_RANGE}
       GROUP BY pr.id`,
      range,
    )
    const [itemPromotions] = await pool.query<Row[]>(
      `SELECT pr.id, COALESCE(NULLIF(pr.name, ''), pr.code, 'Promotion') AS name, pr.code, pr.kind,
              COUNT(DISTINCT oi.orderId) AS uses, COALESCE(SUM(oi.listPrice - oi.unitPrice), 0) AS discount
       FROM order_items oi
       JOIN orders o ON o.id = oi.orderId
       JOIN promotions pr ON pr.id = oi.promotionId
       WHERE o.status = 'Paid' AND ${IN_RANGE}
       GROUP BY pr.id`,
      range,
    )
    const promotions = new Map<string, { id: string; name: string; code?: string; kind: string; uses: number; discount: number }>()
    for (const row of [...cartPromotions, ...itemPromotions]) {
      const id = String(row.id)
      const entry = promotions.get(id) ?? {
        id, name: String(row.name), ...(row.code ? { code: String(row.code) } : {}), kind: String(row.kind), uses: 0, discount: 0,
      }
      entry.uses += num(row.uses)
      entry.discount = money(entry.discount + num(row.discount))
      promotions.set(id, entry)
    }

    const [hours] = await pool.query<Row[]>(
      `SELECT HOUR(${ORDER_DATE}) AS hour, COUNT(*) AS paidOrders,
              COALESCE(SUM(o.total - COALESCE(r.refunded, 0)), 0) AS netSales
       FROM orders o ${REFUNDS}
       WHERE o.orderType = 'purchase' AND o.status = 'Paid' AND ${IN_RANGE}
       GROUP BY hour`,
      range,
    )
    const byHour = new Map(hours.map((row) => [num(row.hour), row]))

    const TRANSACTION_LIMIT = 500
    const [transactions] = await pool.query<Row[]>(
      `SELECT o.id, ${ORDER_DATE} AS at, o.name, o.email, o.status, COALESCE(o.paymentMethod, 'khqr') AS method,
              o.itemCount, o.total, COALESCE(o.discountTotal, 0) AS discount, o.promotionCode,
              COALESCE(r.refunded, 0) AS refunded
       FROM orders o ${REFUNDS}
       WHERE o.orderType = 'purchase' AND ${IN_RANGE}
       ORDER BY at DESC, o.id DESC LIMIT ${TRANSACTION_LIMIT + 1}`,
      range,
    )

    return {
      from,
      to,
      group,
      previous: { from: previousFrom, to: previousTo, totals: previous },
      totals: current,
      series,
      paymentMethods: methods.map((row) => ({ method: String(row.method), orders: num(row.orders), netSales: money(row.netSales) })),
      categories: categories.map((row) => ({ category: String(row.category), itemsSold: num(row.itemsSold), sales: money(row.sales) })),
      products: products.map((row) => ({
        productId: String(row.productId), name: String(row.name), category: String(row.category),
        itemsSold: num(row.itemsSold), sales: money(row.sales),
      })),
      promotions: [...promotions.values()].sort((a, b) => b.discount - a.discount),
      hours: Array.from({ length: 24 }, (_, hour) => ({
        hour,
        paidOrders: num(byHour.get(hour)?.paidOrders),
        netSales: money(byHour.get(hour)?.netSales),
      })),
      transactions: transactions.slice(0, TRANSACTION_LIMIT).map((row) => ({
        id: String(row.id),
        at: iso(row.at as Date | string)!,
        name: String(row.name),
        email: String(row.email),
        status: String(row.status),
        method: String(row.method),
        itemCount: num(row.itemCount),
        total: money(row.total),
        discount: money(row.discount),
        ...(row.promotionCode && num(row.discount) > 0 ? { promotionCode: String(row.promotionCode) } : {}),
        refunded: money(row.refunded),
      })),
      transactionsTruncated: transactions.length > TRANSACTION_LIMIT,
      generatedAt: new Date().toISOString(),
    }
  },
}

export type SalesReport = Awaited<ReturnType<typeof reportRepository.sales>>
