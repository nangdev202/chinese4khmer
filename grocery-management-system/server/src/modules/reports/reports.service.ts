import type { DashboardSummary, InventoryReport, ReceivablesReport, SalesReport } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { num, storeContext, usdRate } from "../../lib/db.js";
import { addDays, eachDay, resolveRange, todayIn, type DayRange } from "../../lib/time.js";
import { batchesByExpiry } from "../inventory/inventory.service.js";
import { listProducts } from "../products/products.service.js";
import { supplierBalances } from "../suppliers/suppliers.service.js";
import { toSale } from "../sales/sales.mapper.js";

const n = (value: Prisma.Decimal | bigint | number | null | undefined) => (value == null ? 0 : typeof value === "bigint" ? Number(value) : num(value as Prisma.Decimal | number));
const VALID = Prisma.sql`s.sale_status IN ('COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED')`;
const inRange = (range: DayRange) => Prisma.sql`s.sold_at >= ${range.start} AND s.sold_at < ${range.endExclusive}`;
/** Revenue, cost and quantity of each line net of returned quantity. */
const NET_LINE = Prisma.sql`(si.quantity_base - si.quantity_returned_base) / si.quantity_base`;

async function salesTotals(range: DayRange) {
  const [row] = await prisma.$queryRaw<
    { revenue: Prisma.Decimal; returns: Prisma.Decimal; discount: Prisma.Decimal; tax: Prisma.Decimal; saleCount: bigint; credit: Prisma.Decimal }[]
  >`SELECT COALESCE(SUM(s.total_khr), 0) AS revenue, COALESCE(SUM(s.refunded_amount_khr), 0) AS returns,
      COALESCE(SUM(s.discount_amount), 0) AS discount, COALESCE(SUM(s.tax_amount), 0) AS tax, COUNT(*) AS saleCount,
      COALESCE(SUM(GREATEST(s.total_khr - s.refunded_amount_khr - s.paid_amount_khr, 0)), 0) AS credit
    FROM sales s WHERE ${VALID} AND ${inRange(range)}`;
  const [cost] = await prisma.$queryRaw<{ cost: Prisma.Decimal }[]>`
    SELECT COALESCE(SUM(si.cost_total_khr * ${NET_LINE}), 0) AS cost
    FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${VALID} AND ${inRange(range)}`;
  const revenue = n(row!.revenue);
  const returns = n(row!.returns);
  const netRevenue = revenue - returns;
  const costTotal = Math.round(n(cost!.cost));
  const saleCount = n(row!.saleCount);
  return {
    revenue,
    returns,
    netRevenue,
    cost: costTotal,
    grossProfit: netRevenue - costTotal,
    margin: netRevenue > 0 ? (netRevenue - costTotal) / netRevenue : 0,
    saleCount,
    averageSale: saleCount ? Math.round(netRevenue / saleCount) : 0,
    discount: n(row!.discount),
    tax: n(row!.tax),
    creditSales: n(row!.credit),
  };
}

async function dailySales(range: DayRange) {
  const rows = await prisma.$queryRaw<{ day: string; revenue: Prisma.Decimal; cost: Prisma.Decimal; saleCount: bigint }[]>`
    SELECT DATE_FORMAT(DATE_ADD(s.sold_at, INTERVAL ${range.offsetMinutes} MINUTE), '%Y-%m-%d') AS day,
      SUM(si.line_total * ${NET_LINE}) AS revenue, SUM(si.cost_total_khr * ${NET_LINE}) AS cost, COUNT(DISTINCT s.id) AS saleCount
    FROM sales s JOIN sale_items si ON si.sale_id = s.id
    WHERE ${VALID} AND ${inRange(range)} GROUP BY day`;
  return eachDay(range.from, range.to).map((date) => {
    const row = rows.find((r) => r.day === date);
    const revenue = Math.round(n(row?.revenue));
    return { date, revenue, profit: revenue - Math.round(n(row?.cost)), saleCount: n(row?.saleCount) };
  });
}

export async function salesReport(query: { from?: string; to?: string }): Promise<SalesReport> {
  const { timezone } = await storeContext();
  const range = resolveRange(query, timezone);
  const [totals, byDay, byCategory, byProduct, byPayment, byCashier] = await Promise.all([
    salesTotals(range),
    dailySales(range),
    prisma.$queryRaw<{ name: string | null; revenue: Prisma.Decimal; cost: Prisma.Decimal; quantity: Prisma.Decimal }[]>`
      SELECT c.category_name AS name, SUM(si.line_total * ${NET_LINE}) AS revenue, SUM(si.cost_total_khr * ${NET_LINE}) AS cost,
        SUM(si.quantity_base - si.quantity_returned_base) AS quantity
      FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products p ON p.id = si.product_id LEFT JOIN categories c ON c.id = p.category_id
      WHERE ${VALID} AND ${inRange(range)} GROUP BY c.id, c.category_name ORDER BY revenue DESC`,
    prisma.$queryRaw<{ id: bigint; name: string; sku: string; unit: string; quantity: Prisma.Decimal; revenue: Prisma.Decimal; cost: Prisma.Decimal }[]>`
      SELECT p.id, p.product_name AS name, p.sku, u.unit_symbol AS unit, SUM(si.quantity_base - si.quantity_returned_base) AS quantity,
        SUM(si.line_total * ${NET_LINE}) AS revenue, SUM(si.cost_total_khr * ${NET_LINE}) AS cost
      FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products p ON p.id = si.product_id JOIN units u ON u.id = p.base_unit_id
      WHERE ${VALID} AND ${inRange(range)} GROUP BY p.id, p.product_name, p.sku, u.unit_symbol ORDER BY revenue DESC LIMIT 25`,
    prisma.$queryRaw<{ method: string; currency: string; amount: Prisma.Decimal; amountKhr: Prisma.Decimal; count: bigint }[]>`
      SELECT pm.method_name AS method, sp.currency_code AS currency, SUM(sp.amount) AS amount, SUM(sp.amount_khr) AS amountKhr, COUNT(*) AS count
      FROM sale_payments sp JOIN payment_methods pm ON pm.id = sp.payment_method_id JOIN sales s ON s.id = sp.sale_id
      WHERE s.sale_status <> 'VOIDED' AND sp.paid_at >= ${range.start} AND sp.paid_at < ${range.endExclusive}
      GROUP BY pm.method_name, sp.currency_code ORDER BY amountKhr DESC`,
    prisma.$queryRaw<{ name: string; revenue: Prisma.Decimal; saleCount: bigint }[]>`
      SELECT u.full_name AS name, SUM(s.total_khr - s.refunded_amount_khr) AS revenue, COUNT(*) AS saleCount
      FROM sales s JOIN users u ON u.id = s.cashier_id WHERE ${VALID} AND ${inRange(range)} GROUP BY u.id, u.full_name ORDER BY revenue DESC`,
  ]);
  return {
    from: range.from,
    to: range.to,
    totals,
    byDay,
    byCategory: byCategory.map((r) => ({ name: r.name ?? "Uncategorized", revenue: Math.round(n(r.revenue)), profit: Math.round(n(r.revenue) - n(r.cost)), quantity: n(r.quantity) })),
    byProduct: byProduct.map((r) => ({ productId: r.id.toString(), name: r.name, sku: r.sku, unitSymbol: r.unit, quantity: n(r.quantity), revenue: Math.round(n(r.revenue)), profit: Math.round(n(r.revenue) - n(r.cost)) })),
    byPaymentMethod: byPayment.map((r) => ({ method: r.method, currencyCode: r.currency, amount: n(r.amount), amountKhr: n(r.amountKhr), count: n(r.count) })),
    byCashier: byCashier.map((r) => ({ name: r.name, revenue: n(r.revenue), saleCount: n(r.saleCount) })),
  };
}

export async function inventoryReport(): Promise<InventoryReport> {
  const { warehouseId, timezone } = await storeContext();
  const rate = (await usdRate()) ?? new Prisma.Decimal(0);
  const thirtyDaysAgo = resolveRange({ from: addDays(todayIn(timezone), -29) }, timezone).start;
  const [valuation, byCategory, counts, damaged, lowStock, expiring, expiredCount] = await Promise.all([
    prisma.$queryRaw<{ value: Prisma.Decimal; retail: Prisma.Decimal; products: bigint }[]>`
      SELECT COALESCE(SUM(GREATEST(s.quantity_on_hand_base, 0) * s.average_cost_khr), 0) AS value,
        COALESCE(SUM(GREATEST(s.quantity_on_hand_base, 0) * COALESCE(CASE WHEN pp.currency_code = 'USD' THEN pp.unit_price * ${rate} ELSE pp.unit_price END, 0)), 0) AS retail,
        COUNT(*) AS products
      FROM products p
      JOIN inventory_stocks s ON s.product_id = p.id AND s.warehouse_id = ${warehouseId}
      LEFT JOIN product_units pu ON pu.product_id = p.id AND pu.is_base_unit = 1
      LEFT JOIN product_prices pp ON pp.product_unit_id = pu.id AND pp.price_type = 'RETAIL' AND pp.effective_to IS NULL
      WHERE p.is_active = 1`,
    prisma.$queryRaw<{ name: string | null; value: Prisma.Decimal; products: bigint }[]>`
      SELECT c.category_name AS name, SUM(GREATEST(s.quantity_on_hand_base, 0) * s.average_cost_khr) AS value, COUNT(*) AS products
      FROM products p JOIN inventory_stocks s ON s.product_id = p.id AND s.warehouse_id = ${warehouseId} LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = 1 GROUP BY c.id, c.category_name ORDER BY value DESC`,
    prisma.$queryRaw<{ low: bigint; out: bigint }[]>`
      SELECT SUM(CASE WHEN COALESCE(s.quantity_on_hand_base, 0) > 0 AND COALESCE(s.quantity_on_hand_base, 0) <= p.reorder_level_base THEN 1 ELSE 0 END) AS low,
        SUM(CASE WHEN COALESCE(s.quantity_on_hand_base, 0) <= 0 THEN 1 ELSE 0 END) AS \`out\`
      FROM products p LEFT JOIN inventory_stocks s ON s.product_id = p.id AND s.warehouse_id = ${warehouseId} WHERE p.is_active = 1`,
    prisma.$queryRaw<{ value: Prisma.Decimal }[]>`
      SELECT COALESCE(SUM(-m.quantity_delta_base * m.unit_cost_khr), 0) AS value FROM inventory_movements m
      WHERE m.movement_type IN ('DAMAGE_OUT', 'EXPIRED_OUT') AND m.movement_at >= ${thirtyDaysAgo}`,
    listProducts({ stock: "low_stock", active: true, page: 1, pageSize: 50, sort: "stock" } as never),
    batchesByExpiry("expiring"),
    batchesByExpiry("expired"),
  ]);
  const outOfStock = await listProducts({ stock: "out_of_stock", active: true, page: 1, pageSize: 50, sort: "name" } as never);
  return {
    totals: {
      productCount: n(valuation[0]?.products),
      valueKhr: Math.round(n(valuation[0]?.value)),
      retailValueKhr: Math.round(n(valuation[0]?.retail)),
      lowStock: n(counts[0]?.low),
      outOfStock: n(counts[0]?.out),
      expiringSoon: expiring.length,
      expired: expiredCount.length,
      damagedKhr: Math.round(n(damaged[0]?.value)),
    },
    byCategory: byCategory.map((r) => ({ name: r.name ?? "Uncategorized", valueKhr: Math.round(n(r.value)), productCount: n(r.products) })),
    lowStock: [...outOfStock.data, ...lowStock.data].slice(0, 50),
    expiring: [...expiredCount, ...expiring].slice(0, 50),
  };
}

export async function receivablesReport(): Promise<ReceivablesReport> {
  const rows = await prisma.$queryRaw<{ id: bigint; name: string; phone: string | null; limit: Prisma.Decimal; opening: Prisma.Decimal; due: Prisma.Decimal | null; oldest: Date | null }[]>`
    SELECT * FROM (
      SELECT c.id, c.customer_name AS name, c.phone, c.credit_limit_khr AS \`limit\`, c.opening_balance_khr AS opening,
        COALESCE(SUM(GREATEST(s.total_khr - s.refunded_amount_khr - s.paid_amount_khr, 0)), 0) AS due,
        MIN(CASE WHEN s.total_khr - s.refunded_amount_khr - s.paid_amount_khr > 0 THEN s.sold_at END) AS oldest
      FROM customers c LEFT JOIN sales s ON s.customer_id = c.id AND s.sale_status NOT IN ('VOIDED', 'DRAFT')
      GROUP BY c.id, c.customer_name, c.phone, c.credit_limit_khr, c.opening_balance_khr
    ) t
    WHERE t.opening + t.due > 0
    ORDER BY t.opening + t.due DESC`;
  const customers = rows.map((r) => ({ id: r.id.toString(), name: r.name, phone: r.phone, balanceKhr: n(r.opening) + n(r.due), creditLimitKhr: n(r.limit), oldestUnpaidAt: r.oldest?.toISOString() ?? null }));
  return { totalKhr: customers.reduce((sum, c) => sum + c.balanceKhr, 0), customers };
}

/** Percentage change (12.5 = +12.5%), or null without a baseline. */
const change = (current: number, previous: number) => (previous > 0 ? ((current - previous) / previous) * 100 : null);

export async function dashboardSummary(): Promise<DashboardSummary> {
  const { timezone } = await storeContext();
  const today = todayIn(timezone);
  const monthStart = `${today.slice(0, 8)}01`;
  const lastMonthStart = addDays(monthStart, -1).slice(0, 8) + "01";
  // Same day-of-month last month, so "vs last month" compares like with like.
  const lastMonthSameDay = (() => {
    const candidate = `${lastMonthStart.slice(0, 8)}${today.slice(8)}`;
    return candidate >= monthStart ? addDays(monthStart, -1) : candidate;
  })();

  const [todayTotals, yesterday, month, lastMonth, trend, expenses, topProducts, lowStock, expiring, recent, receivables, payables, rate] = await Promise.all([
    salesTotals(resolveRange({ from: today, to: today }, timezone)),
    salesTotals(resolveRange({ from: addDays(today, -1), to: addDays(today, -1) }, timezone)),
    salesTotals(resolveRange({ from: monthStart, to: today }, timezone)),
    salesTotals(resolveRange({ from: lastMonthStart, to: lastMonthSameDay }, timezone)),
    dailySales(resolveRange({ from: addDays(today, -13), to: today }, timezone)),
    prisma.expense.aggregate({ where: { status: "POSTED", expenseDate: { gte: resolveRange({ from: monthStart, to: today }, timezone).start } }, _sum: { amountKhr: true } }),
    salesReport({ from: addDays(today, -29), to: today }).then((r) => r.byProduct.slice(0, 6)),
    listProducts({ stock: "low_stock", active: true, page: 1, pageSize: 6, sort: "stock" } as never),
    batchesByExpiry("expiring", 6),
    prisma.sale.findMany({
      where: { saleStatus: { not: "DRAFT" } },
      include: { customer: { select: { id: true, customerName: true, phone: true } }, cashier: { select: { fullName: true } }, _count: { select: { items: true } } },
      orderBy: { soldAt: "desc" },
      take: 6,
    }),
    receivablesReport(),
    supplierBalances(),
    usdRate(),
  ]);
  return {
    usdRate: n(rate),
    today: { revenue: todayTotals.netRevenue, profit: todayTotals.grossProfit, saleCount: todayTotals.saleCount, changeVsYesterday: change(todayTotals.netRevenue, yesterday.netRevenue) },
    month: { revenue: month.netRevenue, profit: month.grossProfit, expenses: n(expenses._sum.amountKhr), changeVsLastMonth: change(month.netRevenue, lastMonth.netRevenue) },
    receivablesKhr: receivables.totalKhr,
    payablesKhr: Math.round([...payables.values()].reduce((sum, p) => sum + Math.max(0, n(p.balance)), 0)),
    trend: trend.map(({ date, revenue, profit }) => ({ date, revenue, profit })),
    topProducts: topProducts.map((p) => ({ name: p.name, quantity: p.quantity, unitSymbol: p.unitSymbol, revenue: p.revenue })),
    lowStock: lowStock.data,
    expiringSoon: expiring,
    recentSales: recent.map(toSale),
  };
}
