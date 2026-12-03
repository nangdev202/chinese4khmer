import type { MyDaySummary } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { num, openShiftOf, storeContext } from "../../lib/db.js";
import { resolveRange, todayIn, type DayRange } from "../../lib/time.js";
import { saleListInclude, toSale } from "../sales/sales.mapper.js";
import { shiftInclude, toShifts } from "../shifts/shifts.service.js";

const VALID = Prisma.sql`s.sale_status IN ('COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED')`;

async function cashierTotals(userId: bigint, range: DayRange) {
  const [row] = await prisma.$queryRaw<{ saleCount: bigint; net: Prisma.Decimal; credit: Prisma.Decimal }[]>`
    SELECT COUNT(*) AS saleCount, COALESCE(SUM(s.total_khr - s.refunded_amount_khr), 0) AS net,
      COALESCE(SUM(GREATEST(s.total_khr - s.refunded_amount_khr - s.paid_amount_khr, 0)), 0) AS credit
    FROM sales s WHERE ${VALID} AND s.cashier_id = ${userId} AND s.sold_at >= ${range.start} AND s.sold_at < ${range.endExclusive}`;
  return { saleCount: Number(row!.saleCount), netKhr: Math.round(num(row!.net)), creditKhr: Math.round(num(row!.credit)) };
}

/** Cash payments the user took today, in KHR (net of change given). */
async function cashTaken(userId: bigint, range: DayRange) {
  const [row] = await prisma.$queryRaw<{ cash: Prisma.Decimal }[]>`
    SELECT COALESCE(SUM(p.amount_khr), 0) AS cash FROM sale_payments p
    JOIN payment_methods m ON m.id = p.payment_method_id
    WHERE p.received_by = ${userId} AND m.cash_account_type = 'CASH' AND p.paid_at >= ${range.start} AND p.paid_at < ${range.endExclusive}`;
  return Math.round(num(row!.cash));
}

/** A staff member's own numbers for the staff home page. */
export async function myDay(userId: bigint, canHandleOnline: boolean): Promise<MyDaySummary> {
  const { timezone } = await storeContext();
  const today = todayIn(timezone);
  const todayRange = resolveRange({ from: today, to: today }, timezone);
  const monthRange = resolveRange({ from: `${today.slice(0, 8)}01`, to: today }, timezone);
  const [todayTotals, cashKhr, month, shift, recent, openOnline] = await Promise.all([
    cashierTotals(userId, todayRange),
    cashTaken(userId, todayRange),
    cashierTotals(userId, monthRange),
    openShiftOf(prisma, userId),
    prisma.sale.findMany({ where: { cashierId: userId, saleStatus: { not: "DRAFT" } }, include: saleListInclude, orderBy: { soldAt: "desc" }, take: 8 }),
    canHandleOnline ? prisma.onlineOrder.count({ where: { status: { in: ["PENDING", "CONFIRMED", "READY", "OUT_FOR_DELIVERY"] } } }) : Promise.resolve(null),
  ]);
  const shiftRow = shift ? await prisma.cashShift.findUnique({ where: { id: shift.id }, include: shiftInclude }) : null;
  return {
    today: { saleCount: todayTotals.saleCount, netKhr: todayTotals.netKhr, cashKhr, creditKhr: todayTotals.creditKhr },
    month: { saleCount: month.saleCount, netKhr: month.netKhr },
    openShift: shiftRow ? ((await toShifts([shiftRow]))[0] ?? null) : null,
    recentSales: recent.map(toSale),
    openOnlineOrders: openOnline,
  };
}
