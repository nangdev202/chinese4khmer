import type { DashboardSummary, InventoryReport, PaymentMethod, SalesReport } from "@grocery/shared";
import { prisma } from "../../config/database.js";
import { addDays, eachDay, formatDay, startOfDay } from "../../lib/validators.js";
import { stockStatusOf } from "../products/products.routes.js";
import { saleInclude, toSale } from "../sales/sales.routes.js";

const round = (value: number) => Math.round(value * 100) / 100;

/** Revenue excludes tax (it belongs to the tax office) and counts only completed, unrefunded sales. */
export async function salesReport(start: Date, endExclusive: Date): Promise<SalesReport> {
  const sales = await prisma.sale.findMany({
    where: { soldAt: { gte: start, lt: endExclusive }, status: { in: ["COMPLETED", "REFUNDED"] } },
    select: {
      status: true,
      soldAt: true,
      paymentMethod: true,
      subtotal: true,
      discount: true,
      tax: true,
      total: true,
      items: {
        select: {
          productId: true,
          name: true,
          quantity: true,
          unitCost: true,
          discount: true,
          unitPrice: true,
          product: { select: { categoryId: true, category: { select: { name: true } } } },
        },
      },
    },
  });

  const byDay = new Map(eachDay(start, endExclusive).map((date) => [date, { date, revenue: 0, orders: 0, grossProfit: 0 }]));
  const products = new Map<string, { productId: string; name: string; quantity: number; revenue: number; grossProfit: number }>();
  const categories = new Map<string, { categoryId: string; name: string; revenue: number; quantity: number }>();
  const payments = new Map<PaymentMethod, { method: PaymentMethod; revenue: number; orders: number }>();
  const totals = { revenue: 0, cost: 0, tax: 0, discount: 0, orders: 0, refunds: 0 };

  for (const sale of sales) {
    if (sale.status === "REFUNDED") {
      totals.refunds += sale.total.toNumber();
      continue;
    }
    const revenue = sale.subtotal.sub(sale.discount).toNumber();
    let cost = 0;
    for (const item of sale.items) {
      const qty = item.quantity.toNumber();
      const lineRevenue = item.quantity.mul(item.unitPrice).sub(item.discount).toNumber();
      const lineCost = qty * item.unitCost.toNumber();
      cost += lineCost;

      const p = products.get(item.productId) ?? { productId: item.productId, name: item.name, quantity: 0, revenue: 0, grossProfit: 0 };
      p.quantity += qty;
      p.revenue += lineRevenue;
      p.grossProfit += lineRevenue - lineCost;
      products.set(item.productId, p);

      const c = categories.get(item.product.categoryId) ?? { categoryId: item.product.categoryId, name: item.product.category.name, revenue: 0, quantity: 0 };
      c.revenue += lineRevenue;
      c.quantity += qty;
      categories.set(item.product.categoryId, c);
    }

    totals.revenue += revenue;
    totals.cost += cost;
    totals.tax += sale.tax.toNumber();
    totals.discount += sale.discount.toNumber();
    totals.orders += 1;

    const day = byDay.get(formatDay(sale.soldAt));
    if (day) {
      day.revenue += revenue;
      day.orders += 1;
      day.grossProfit += revenue - cost;
    }
    const pm = payments.get(sale.paymentMethod) ?? { method: sale.paymentMethod, revenue: 0, orders: 0 };
    pm.revenue += revenue;
    pm.orders += 1;
    payments.set(sale.paymentMethod, pm);
  }

  const grossProfit = totals.revenue - totals.cost;
  return {
    range: { from: formatDay(start), to: formatDay(addDays(endExclusive, -1)) },
    totals: {
      revenue: round(totals.revenue),
      cost: round(totals.cost),
      grossProfit: round(grossProfit),
      marginPct: totals.revenue > 0 ? round((grossProfit / totals.revenue) * 100) : 0,
      orders: totals.orders,
      averageOrder: totals.orders > 0 ? round(totals.revenue / totals.orders) : 0,
      tax: round(totals.tax),
      discount: round(totals.discount),
      refunds: round(totals.refunds),
    },
    byDay: [...byDay.values()].map((d) => ({ ...d, revenue: round(d.revenue), grossProfit: round(d.grossProfit) })),
    topProducts: [...products.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10)
      .map((p) => ({ ...p, quantity: round(p.quantity), revenue: round(p.revenue), grossProfit: round(p.grossProfit) })),
    byCategory: [...categories.values()].sort((a, b) => b.revenue - a.revenue).map((c) => ({ ...c, revenue: round(c.revenue), quantity: round(c.quantity) })),
    byPaymentMethod: [...payments.values()].map((p) => ({ ...p, revenue: round(p.revenue) })),
  };
}

export async function inventoryReport(): Promise<InventoryReport> {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    select: { stockQuantity: true, reorderLevel: true, costPrice: true, salePrice: true, categoryId: true, category: { select: { name: true } } },
  });
  const totals = { products: products.length, units: 0, costValue: 0, retailValue: 0, lowStock: 0, outOfStock: 0 };
  const categories = new Map<string, InventoryReport["byCategory"][number]>();

  for (const p of products) {
    const qty = Math.max(0, p.stockQuantity.toNumber());
    const cost = qty * p.costPrice.toNumber();
    const retail = qty * p.salePrice.toNumber();
    totals.units += qty;
    totals.costValue += cost;
    totals.retailValue += retail;
    const status = stockStatusOf(p.stockQuantity, p.reorderLevel);
    if (status === "low_stock") totals.lowStock += 1;
    if (status === "out_of_stock") totals.outOfStock += 1;

    const c = categories.get(p.categoryId) ?? { categoryId: p.categoryId, name: p.category.name, products: 0, costValue: 0, retailValue: 0 };
    c.products += 1;
    c.costValue += cost;
    c.retailValue += retail;
    categories.set(p.categoryId, c);
  }

  return {
    totals: { ...totals, units: round(totals.units), costValue: round(totals.costValue), retailValue: round(totals.retailValue) },
    byCategory: [...categories.values()].sort((a, b) => b.retailValue - a.retailValue).map((c) => ({ ...c, costValue: round(c.costValue), retailValue: round(c.retailValue) })),
  };
}

export async function dashboardSummary(): Promise<DashboardSummary> {
  const today = startOfDay(new Date());
  const tomorrow = addDays(today, 1);
  const yesterday = addDays(today, -1);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  // Same point in last month, so "vs last month" compares like with like.
  const lastMonthSamePoint = addDays(new Date(today.getFullYear(), today.getMonth() - 1, today.getDate()), 1);
  const weekStart = addDays(today, -13);

  const [monthReport, lastMonthReport, twoWeeks, inventory, monthExpenses, lowStockRows, recent] = await Promise.all([
    salesReport(monthStart, tomorrow),
    salesReport(lastMonthStart, lastMonthSamePoint < monthStart ? lastMonthSamePoint : monthStart),
    salesReport(weekStart, tomorrow),
    inventoryReport(),
    prisma.expense.aggregate({ where: { spentAt: { gte: monthStart, lt: tomorrow } }, _sum: { amount: true } }),
    prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Product"
      WHERE "isActive" = true AND "stockQuantity" <= "reorderLevel"
      ORDER BY ("stockQuantity" - "reorderLevel") ASC LIMIT 6`,
    prisma.sale.findMany({ include: saleInclude, orderBy: { soldAt: "desc" }, take: 6 }),
  ]);

  const lowStock = await prisma.product.findMany({
    where: { id: { in: lowStockRows.map((r) => r.id) } },
    include: { category: { select: { name: true } }, unit: { select: { shortName: true } } },
  });
  const order = new Map(lowStockRows.map((r, i) => [r.id, i]));
  lowStock.sort((a, b) => order.get(a.id)! - order.get(b.id)!);

  const dayOf = (date: Date) => twoWeeks.byDay.find((d) => d.date === formatDay(date)) ?? { revenue: 0, orders: 0 };
  const todayStats = dayOf(today);
  const yesterdayStats = dayOf(yesterday);

  return {
    today: { revenue: todayStats.revenue, orders: todayStats.orders, averageOrder: todayStats.orders ? round(todayStats.revenue / todayStats.orders) : 0 },
    yesterday: { revenue: yesterdayStats.revenue, orders: yesterdayStats.orders },
    month: { revenue: monthReport.totals.revenue, expenses: round(monthExpenses._sum.amount?.toNumber() ?? 0), grossProfit: monthReport.totals.grossProfit },
    lastMonth: { revenue: lastMonthReport.totals.revenue },
    stock: { products: inventory.totals.products, lowStock: inventory.totals.lowStock, outOfStock: inventory.totals.outOfStock },
    salesByDay: twoWeeks.byDay.map(({ date, revenue, orders }) => ({ date, revenue, orders })),
    lowStockProducts: lowStock.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      stockQuantity: p.stockQuantity.toNumber(),
      reorderLevel: p.reorderLevel.toNumber(),
      stockStatus: stockStatusOf(p.stockQuantity, p.reorderLevel),
      category: p.category.name,
      unit: p.unit.shortName,
    })),
    recentSales: recent.map(toSale),
  };
}
