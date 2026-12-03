import type { CurrencyCode, DailyReport, ProfitLossReport, PurchasesReport } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { num, storeContext } from "../../lib/db.js";
import { eachDay, resolveRange, todayIn, type DayRange } from "../../lib/time.js";
import { shiftInclude, toShifts } from "../shifts/shifts.service.js";
import { supplierBalances } from "../suppliers/suppliers.service.js";

const n = (value: Prisma.Decimal | bigint | number | null | undefined) => (value == null ? 0 : typeof value === "bigint" ? Number(value) : num(value as Prisma.Decimal | number));
const r0 = (value: number) => Math.round(value);
const VALID = Prisma.sql`s.sale_status IN ('COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED')`;
const NET_LINE = Prisma.sql`(si.quantity_base - si.quantity_returned_base) / si.quantity_base`;
const between = (column: Prisma.Sql, range: DayRange) => Prisma.sql`${column} >= ${range.start} AND ${column} < ${range.endExclusive}`;
const localMonth = (column: Prisma.Sql, range: DayRange) => Prisma.sql`DATE_FORMAT(DATE_ADD(${column}, INTERVAL ${range.offsetMinutes} MINUTE), '%Y-%m')`;
const localDayOf = (column: Prisma.Sql, range: DayRange) => Prisma.sql`DATE_FORMAT(DATE_ADD(${column}, INTERVAL ${range.offsetMinutes} MINUTE), '%Y-%m-%d')`;

// ─── Profit and loss ─────────────────────────────────────────────────────────

/**
 * Net sales − cost of goods sold = gross profit; − stock losses (damaged, expired, count
 * differences, unsellable returns) − expenses = net profit. Sales and their returns are counted on
 * the sale date, so margins line up with the goods that were sold.
 */
export async function profitLossReport(query: { from?: string; to?: string }): Promise<ProfitLossReport> {
  const { timezone } = await storeContext();
  const range = resolveRange(query, timezone);
  const month = (column: Prisma.Sql) => localMonth(column, range);

  const [sales, cogs, losses, unsellableReturns, expenses] = await Promise.all([
    prisma.$queryRaw<{ month: string; gross: Prisma.Decimal; returns: Prisma.Decimal; discount: Prisma.Decimal; tax: Prisma.Decimal }[]>`
      SELECT ${month(Prisma.sql`s.sold_at`)} AS month, SUM(s.total_khr) AS gross, SUM(s.refunded_amount_khr) AS returns,
        SUM(s.discount_amount) AS discount, SUM(s.tax_amount) AS tax
      FROM sales s WHERE ${VALID} AND ${between(Prisma.sql`s.sold_at`, range)} GROUP BY month`,
    prisma.$queryRaw<{ month: string; cost: Prisma.Decimal }[]>`
      SELECT ${month(Prisma.sql`s.sold_at`)} AS month, SUM(si.cost_total_khr * ${NET_LINE}) AS cost
      FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${VALID} AND ${between(Prisma.sql`s.sold_at`, range)} GROUP BY month`,
    prisma.$queryRaw<{ month: string; type: string; value: Prisma.Decimal }[]>`
      SELECT ${month(Prisma.sql`m.movement_at`)} AS month, m.movement_type AS type, SUM(-m.quantity_delta_base * m.unit_cost_khr) AS value
      FROM inventory_movements m
      WHERE m.movement_type IN ('DAMAGE_OUT', 'EXPIRED_OUT', 'ADJUSTMENT_OUT', 'ADJUSTMENT_IN') AND ${between(Prisma.sql`m.movement_at`, range)}
      GROUP BY month, m.movement_type`,
    // Returned goods that were not restocked: their cost left COGS with the return but the goods are gone.
    prisma.$queryRaw<{ month: string; condition: string; value: Prisma.Decimal }[]>`
      SELECT ${month(Prisma.sql`s.sold_at`)} AS month, sri.restock_condition AS \`condition\`, SUM(sri.quantity_base * si.unit_cost_khr_snapshot) AS value
      FROM sales_return_items sri JOIN sales_returns sr ON sr.id = sri.sales_return_id JOIN sale_items si ON si.id = sri.sale_item_id JOIN sales s ON s.id = si.sale_id
      WHERE sr.status = 'POSTED' AND sri.restock_condition <> 'SELLABLE' AND ${VALID} AND ${between(Prisma.sql`s.sold_at`, range)}
      GROUP BY month, sri.restock_condition`,
    prisma.$queryRaw<{ month: string; category: string; amount: Prisma.Decimal }[]>`
      SELECT ${month(Prisma.sql`e.expense_date`)} AS month, ec.category_name AS category, SUM(e.amount_khr) AS amount
      FROM expenses e JOIN expense_categories ec ON ec.id = e.expense_category_id
      WHERE e.status = 'POSTED' AND ${between(Prisma.sql`e.expense_date`, range)} GROUP BY month, ec.category_name`,
  ]);

  const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);
  const gross = sum(sales, (r) => n(r.gross));
  const returns = sum(sales, (r) => n(r.returns));
  const net = gross - returns;
  const costOfGoods = r0(sum(cogs, (r) => n(r.cost)));
  const grossProfit = net - costOfGoods;
  const lossOf = (types: string[]) => sum(losses.filter((l) => types.includes(l.type)), (l) => n(l.value));
  const damaged = r0(lossOf(["DAMAGE_OUT"]) + sum(unsellableReturns.filter((u) => u.condition !== "EXPIRED"), (u) => n(u.value)));
  const expired = r0(lossOf(["EXPIRED_OUT"]) + sum(unsellableReturns.filter((u) => u.condition === "EXPIRED"), (u) => n(u.value)));
  // ADJUSTMENT_IN rows have positive deltas, so their "value" is negative: found stock offsets losses.
  const countDifferences = r0(lossOf(["ADJUSTMENT_OUT", "ADJUSTMENT_IN"]));
  const lossTotal = damaged + expired + countDifferences;

  const byCategory = new Map<string, number>();
  for (const e of expenses) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + n(e.amount));
  const expensesTotal = sum(expenses, (e) => n(e.amount));
  const netProfit = grossProfit - lossTotal - expensesTotal;

  const months = [...new Set(eachDay(range.from, range.to).map((d) => d.slice(0, 7)))];
  const byMonth = months.map((m) => {
    const revenue = sum(sales.filter((r) => r.month === m), (r) => n(r.gross) - n(r.returns));
    const monthGross = revenue - r0(sum(cogs.filter((r) => r.month === m), (r) => n(r.cost)));
    const monthLosses = sum(losses.filter((l) => l.month === m), (l) => n(l.value)) + sum(unsellableReturns.filter((u) => u.month === m), (u) => n(u.value));
    const monthExpenses = sum(expenses.filter((e) => e.month === m), (e) => n(e.amount));
    return { month: m, revenue, grossProfit: monthGross, expenses: monthExpenses, netProfit: r0(monthGross - monthLosses - monthExpenses) };
  });

  return {
    from: range.from,
    to: range.to,
    revenue: { gross, returns, discounts: sum(sales, (r) => n(r.discount)), net, tax: sum(sales, (r) => n(r.tax)) },
    costOfGoods,
    grossProfit,
    grossMargin: net > 0 ? grossProfit / net : 0,
    stockLosses: { damaged, expired, countDifferences, total: lossTotal },
    expenses: [...byCategory.entries()].map(([category, amountKhr]) => ({ category, amountKhr })).sort((a, b) => b.amountKhr - a.amountKhr),
    expensesTotal,
    netProfit: r0(netProfit),
    netMargin: net > 0 ? netProfit / net : 0,
    byMonth,
  };
}

// ─── Purchases ───────────────────────────────────────────────────────────────

const RECEIPT_VALUE = Prisma.sql`gri.quantity_base * gri.unit_cost_khr`;

export async function purchasesReport(query: { from?: string; to?: string }): Promise<PurchasesReport> {
  const { timezone } = await storeContext();
  const range = resolveRange(query, timezone);
  const [ordered, received, returned, paid, bySupplier, byProduct, receivedDaily, paidDaily, balances, openings] = await Promise.all([
    prisma.$queryRaw<{ count: bigint; total: Prisma.Decimal | null }[]>`
      SELECT COUNT(*) AS count, SUM(total_khr) AS total FROM purchase_orders po WHERE po.status <> 'CANCELLED' AND ${between(Prisma.sql`po.order_date`, range)}`,
    prisma.$queryRaw<{ total: Prisma.Decimal | null }[]>`
      SELECT SUM(${RECEIPT_VALUE}) AS total FROM goods_receipt_items gri JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
      WHERE gr.status = 'POSTED' AND ${between(Prisma.sql`gr.received_at`, range)}`,
    prisma.$queryRaw<{ total: Prisma.Decimal | null }[]>`
      SELECT SUM(total_khr) AS total FROM purchase_returns pr WHERE pr.status = 'POSTED' AND ${between(Prisma.sql`pr.returned_at`, range)}`,
    prisma.$queryRaw<{ total: Prisma.Decimal | null }[]>`
      SELECT SUM(amount_khr) AS total FROM purchase_payments pp WHERE ${between(Prisma.sql`pp.paid_at`, range)}`,
    prisma.$queryRaw<{ id: bigint; name: string; orders: bigint; received: Prisma.Decimal | null; paid: Prisma.Decimal | null }[]>`
      SELECT sp.id, sp.supplier_name AS name,
        (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id = sp.id AND po.status <> 'CANCELLED' AND ${between(Prisma.sql`po.order_date`, range)}) AS orders,
        (SELECT SUM(${RECEIPT_VALUE}) FROM goods_receipt_items gri JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id JOIN purchase_orders po ON po.id = gr.purchase_order_id
          WHERE po.supplier_id = sp.id AND gr.status = 'POSTED' AND ${between(Prisma.sql`gr.received_at`, range)}) AS received,
        (SELECT SUM(pp.amount_khr) FROM purchase_payments pp JOIN purchase_orders po ON po.id = pp.purchase_order_id
          WHERE po.supplier_id = sp.id AND ${between(Prisma.sql`pp.paid_at`, range)}) AS paid
      FROM suppliers sp`,
    prisma.$queryRaw<{ id: bigint; name: string; sku: string; unit: string; quantity: Prisma.Decimal; cost: Prisma.Decimal }[]>`
      SELECT p.id, p.product_name AS name, p.sku, u.unit_symbol AS unit, SUM(gri.quantity_base) AS quantity, SUM(${RECEIPT_VALUE}) AS cost
      FROM goods_receipt_items gri JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id JOIN products p ON p.id = gri.product_id JOIN units u ON u.id = p.base_unit_id
      WHERE gr.status = 'POSTED' AND ${between(Prisma.sql`gr.received_at`, range)}
      GROUP BY p.id, p.product_name, p.sku, u.unit_symbol ORDER BY cost DESC LIMIT 50`,
    prisma.$queryRaw<{ day: string; total: Prisma.Decimal }[]>`
      SELECT ${localDayOf(Prisma.sql`gr.received_at`, range)} AS day, SUM(${RECEIPT_VALUE}) AS total
      FROM goods_receipt_items gri JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
      WHERE gr.status = 'POSTED' AND ${between(Prisma.sql`gr.received_at`, range)} GROUP BY day`,
    prisma.$queryRaw<{ day: string; total: Prisma.Decimal }[]>`
      SELECT ${localDayOf(Prisma.sql`pp.paid_at`, range)} AS day, SUM(pp.amount_khr) AS total
      FROM purchase_payments pp WHERE ${between(Prisma.sql`pp.paid_at`, range)} GROUP BY day`,
    supplierBalances(),
    prisma.supplier.findMany({ select: { id: true, openingBalanceKhr: true } }),
  ]);

  const balanceOf = (id: bigint) => n(balances.get(id)?.balance) + n(openings.find((o) => o.id === id)?.openingBalanceKhr);
  const payables = openings.reduce((total, s) => total + Math.max(0, balanceOf(s.id)), 0);
  return {
    from: range.from,
    to: range.to,
    totals: {
      orderCount: n(ordered[0]?.count),
      orderedKhr: r0(n(ordered[0]?.total)),
      receivedKhr: r0(n(received[0]?.total)),
      returnedKhr: r0(n(returned[0]?.total)),
      paidKhr: r0(n(paid[0]?.total)),
      payablesKhr: r0(payables),
    },
    bySupplier: bySupplier
      .map((s) => ({ supplierId: s.id.toString(), name: s.name, orderCount: n(s.orders), receivedKhr: r0(n(s.received)), paidKhr: r0(n(s.paid)), balanceKhr: r0(balanceOf(s.id)) }))
      .filter((s) => s.orderCount || s.receivedKhr || s.paidKhr || s.balanceKhr)
      .sort((a, b) => b.receivedKhr - a.receivedKhr),
    byProduct: byProduct.map((p) => ({ productId: p.id.toString(), name: p.name, sku: p.sku, unitSymbol: p.unit, quantity: n(p.quantity), costKhr: r0(n(p.cost)), averageCostKhr: n(p.quantity) ? r0(n(p.cost) / n(p.quantity)) : 0 })),
    byDay: eachDay(range.from, range.to).map((date) => ({ date, receivedKhr: r0(n(receivedDaily.find((d) => d.day === date)?.total)), paidKhr: r0(n(paidDaily.find((d) => d.day === date)?.total)) })),
  };
}

// ─── End of day ──────────────────────────────────────────────────────────────

/** Everything that happened on one store day: the Z report a manager checks at closing. */
export async function dailyReport(query: { date?: string }): Promise<DailyReport> {
  const { timezone } = await storeContext();
  const date = query.date ?? todayIn(timezone);
  const range = resolveRange({ from: date, to: date }, timezone);
  const inDay = (column: Prisma.Sql) => between(column, range);

  const [sales, cost, returns, voided, payments, byCashier, byHour, cash, expenses, received, shifts] = await Promise.all([
    prisma.$queryRaw<{ count: bigint; gross: Prisma.Decimal | null; discount: Prisma.Decimal | null; tax: Prisma.Decimal | null; refunded: Prisma.Decimal | null; credit: Prisma.Decimal | null }[]>`
      SELECT COUNT(*) AS count, SUM(s.total_khr) AS gross, SUM(s.discount_amount) AS discount, SUM(s.tax_amount) AS tax, SUM(s.refunded_amount_khr) AS refunded,
        SUM(GREATEST(s.total_khr - s.refunded_amount_khr - s.paid_amount_khr, 0)) AS credit
      FROM sales s WHERE ${VALID} AND ${inDay(Prisma.sql`s.sold_at`)}`,
    prisma.$queryRaw<{ cost: Prisma.Decimal | null }[]>`
      SELECT SUM(si.cost_total_khr * ${NET_LINE}) AS cost FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${VALID} AND ${inDay(Prisma.sql`s.sold_at`)}`,
    prisma.$queryRaw<{ total: Prisma.Decimal | null }[]>`
      SELECT SUM(refund_amount_khr) AS total FROM sales_returns sr WHERE sr.status = 'POSTED' AND ${inDay(Prisma.sql`sr.returned_at`)}`,
    prisma.$queryRaw<{ count: bigint; total: Prisma.Decimal | null }[]>`
      SELECT COUNT(*) AS count, SUM(total_khr) AS total FROM sales s WHERE s.sale_status = 'VOIDED' AND ${inDay(Prisma.sql`s.voided_at`)}`,
    prisma.$queryRaw<{ method: string; currency: string; amount: Prisma.Decimal; amountKhr: Prisma.Decimal; count: bigint }[]>`
      SELECT pm.method_name AS method, sp.currency_code AS currency, SUM(sp.amount) AS amount, SUM(sp.amount_khr) AS amountKhr, COUNT(*) AS count
      FROM sale_payments sp JOIN payment_methods pm ON pm.id = sp.payment_method_id JOIN sales s ON s.id = sp.sale_id
      WHERE s.sale_status <> 'VOIDED' AND ${inDay(Prisma.sql`sp.paid_at`)}
      GROUP BY pm.method_name, sp.currency_code ORDER BY amountKhr DESC`,
    prisma.$queryRaw<{ name: string; count: bigint; net: Prisma.Decimal }[]>`
      SELECT u.full_name AS name, COUNT(*) AS count, SUM(s.total_khr - s.refunded_amount_khr) AS net
      FROM sales s JOIN users u ON u.id = s.cashier_id WHERE ${VALID} AND ${inDay(Prisma.sql`s.sold_at`)}
      GROUP BY u.id, u.full_name ORDER BY net DESC`,
    prisma.$queryRaw<{ hour: number; count: bigint; net: Prisma.Decimal }[]>`
      SELECT HOUR(DATE_ADD(s.sold_at, INTERVAL ${range.offsetMinutes} MINUTE)) AS hour, COUNT(*) AS count, SUM(s.total_khr - s.refunded_amount_khr) AS net
      FROM sales s WHERE ${VALID} AND ${inDay(Prisma.sql`s.sold_at`)} GROUP BY hour`,
    prisma.$queryRaw<{ account: string; currency: string; inAmount: Prisma.Decimal; outAmount: Prisma.Decimal }[]>`
      SELECT ca.account_name AS account, ca.currency_code AS currency,
        SUM(CASE WHEN ct.direction = 'IN' THEN ct.amount ELSE 0 END) AS inAmount, SUM(CASE WHEN ct.direction = 'OUT' THEN ct.amount ELSE 0 END) AS outAmount
      FROM cash_transactions ct JOIN cash_accounts ca ON ca.id = ct.cash_account_id WHERE ${inDay(Prisma.sql`ct.transaction_at`)}
      GROUP BY ca.id, ca.account_name, ca.currency_code ORDER BY ca.account_name`,
    prisma.expense.aggregate({ where: { status: "POSTED", expenseDate: { gte: range.start, lt: range.endExclusive } }, _sum: { amountKhr: true } }),
    prisma.$queryRaw<{ total: Prisma.Decimal | null }[]>`
      SELECT SUM(${RECEIPT_VALUE}) AS total FROM goods_receipt_items gri JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
      WHERE gr.status = 'POSTED' AND ${inDay(Prisma.sql`gr.received_at`)}`,
    prisma.cashShift.findMany({
      where: { OR: [{ openedAt: { gte: range.start, lt: range.endExclusive } }, { closedAt: { gte: range.start, lt: range.endExclusive } }, { status: "OPEN", openedAt: { lt: range.endExclusive } }] },
      include: shiftInclude,
      orderBy: { openedAt: "asc" },
    }),
  ]);

  const s = sales[0]!;
  const gross = n(s.gross);
  const ownReturns = n(s.refunded);
  const costKhr = r0(n(cost[0]?.cost));
  return {
    date,
    sales: {
      count: n(s.count),
      grossKhr: gross,
      discountKhr: n(s.discount),
      taxKhr: n(s.tax),
      netKhr: gross - ownReturns,
      returnsKhr: n(returns[0]?.total),
      voidedCount: n(voided[0]?.count),
      voidedKhr: n(voided[0]?.total),
      creditKhr: n(s.credit),
      costKhr,
      profitKhr: gross - ownReturns - costKhr,
    },
    payments: payments.map((p) => ({ method: p.method, currencyCode: p.currency as CurrencyCode, amount: n(p.amount), amountKhr: n(p.amountKhr), count: n(p.count) })),
    byCashier: byCashier.map((c) => ({ name: c.name, saleCount: n(c.count), netKhr: n(c.net) })),
    byHour: Array.from({ length: 24 }, (_, hour) => {
      const row = byHour.find((h) => Number(h.hour) === hour);
      return { hour, saleCount: n(row?.count), netKhr: n(row?.net) };
    }),
    cash: cash.map((c) => ({ account: c.account, currencyCode: c.currency as CurrencyCode, inAmount: n(c.inAmount), outAmount: n(c.outAmount) })),
    expensesKhr: n(expenses._sum.amountKhr),
    purchasesReceivedKhr: r0(n(received[0]?.total)),
    shifts: await toShifts(shifts),
  };
}
