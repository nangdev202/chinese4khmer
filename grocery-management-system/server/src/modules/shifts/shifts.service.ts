import type { CashShift, CashShiftDetail, CashTransactionType, CurrencyCode } from "@grocery/shared";
import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, nextDocumentNo, num, openShiftOf, rateToKhr, recordCash, round2, runInTransaction, storeContext, toKhr, ZERO, type Tx } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import type { Actor } from "../../lib/http.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { resolveRange } from "../../lib/time.js";
import type { CloseShiftInput, OpenShiftInput, ShiftCashInput, ShiftListQuery } from "./shifts.schema.js";

type Client = Tx | PrismaClient;

export const shiftInclude = {
  user: { select: { id: true, fullName: true } },
  closer: { select: { fullName: true } },
  device: { select: { deviceName: true } },
} satisfies Prisma.CashShiftInclude;

export type ShiftRow = Prisma.CashShiftGetPayload<{ include: typeof shiftInclude }>;

/** The active cash-drawer account for a currency (where floats, pay-ins and over/short go). */
export async function drawerAccount(client: Client, currencyCode: string) {
  const account = await client.cashAccount.findFirst({ where: { accountType: "CASH", currencyCode, isActive: true }, orderBy: { id: "asc" } });
  if (!account) throw HttpError.badRequest(`There is no active ${currencyCode} cash drawer account. Add one in Settings → Currency & payments.`, "NO_CASH_ACCOUNT");
  return account;
}

/** Net cash-drawer movement of a shift per currency (cash accounts only). */
export async function drawerMovements(client: Client, shiftId: bigint) {
  const rows = await client.$queryRaw<{ currency: string; type: CashTransactionType; direction: "IN" | "OUT"; amount: Prisma.Decimal }[]>`
    SELECT ct.currency_code AS currency, ct.transaction_type AS type, ct.direction, SUM(ct.amount) AS amount
    FROM cash_transactions ct JOIN cash_accounts ca ON ca.id = ct.cash_account_id
    WHERE ct.shift_id = ${shiftId} AND ca.account_type = 'CASH'
    GROUP BY ct.currency_code, ct.transaction_type, ct.direction`;
  const net = { KHR: ZERO, USD: ZERO };
  for (const row of rows) {
    const key = row.currency === "USD" ? "USD" : "KHR";
    net[key] = row.direction === "IN" ? net[key].add(D(row.amount)) : net[key].sub(D(row.amount));
  }
  return { rows, net };
}

/** What should be in the drawer now: opening float plus net drawer movements. */
export async function expectedCash(client: Client, shift: { id: bigint; openingFloatKhr: Prisma.Decimal; openingFloatUsd: Prisma.Decimal }) {
  const { net } = await drawerMovements(client, shift.id);
  return { khr: shift.openingFloatKhr.add(net.KHR), usd: shift.openingFloatUsd.add(net.USD) };
}

async function salesTotals(shiftIds: bigint[]) {
  if (shiftIds.length === 0) return new Map<bigint, { count: number; net: number }>();
  const rows = await prisma.sale.groupBy({
    by: ["shiftId"],
    where: { shiftId: { in: shiftIds }, saleStatus: { in: ["COMPLETED", "PARTIALLY_RETURNED", "RETURNED"] } },
    _count: { _all: true },
    _sum: { totalKhr: true, refundedAmountKhr: true },
  });
  return new Map(rows.map((r) => [r.shiftId!, { count: r._count._all, net: num(D(r._sum.totalKhr ?? 0).sub(r._sum.refundedAmountKhr ?? 0)) }]));
}

export async function toShifts(rows: ShiftRow[]): Promise<CashShift[]> {
  const totals = await salesTotals(rows.map((r) => r.id));
  return Promise.all(
    rows.map(async (row) => {
      const expected = row.status === "CLOSED" ? { khr: row.expectedKhr ?? ZERO, usd: row.expectedUsd ?? ZERO } : await expectedCash(prisma, row);
      return {
        id: row.id.toString(),
        shiftNo: row.shiftNo,
        status: row.status,
        cashier: { id: row.user.id.toString(), name: row.user.fullName },
        device: row.device?.deviceName ?? null,
        openedAt: row.openedAt.toISOString(),
        closedAt: row.closedAt?.toISOString() ?? null,
        closedBy: row.closer?.fullName ?? null,
        openingFloat: { khr: num(row.openingFloatKhr), usd: num(row.openingFloatUsd) },
        expected: { khr: num(expected.khr), usd: num(expected.usd) },
        counted: row.countedKhr == null ? null : { khr: num(row.countedKhr), usd: num(row.countedUsd) },
        differenceKhr: row.differenceKhr == null ? null : num(row.differenceKhr),
        openingNotes: row.openingNotes,
        closingNotes: row.closingNotes,
        saleCount: totals.get(row.id)?.count ?? 0,
        salesKhr: totals.get(row.id)?.net ?? 0,
      };
    }),
  );
}

export async function shiftDetail(shiftId: bigint): Promise<CashShiftDetail> {
  const row = await prisma.cashShift.findUnique({ where: { id: shiftId }, include: shiftInclude });
  if (!row) throw HttpError.notFound("Shift not found");
  const [base] = await toShifts([row]);
  const end = row.closedAt ?? new Date();
  const [payments, drawer, returns, voided, credit] = await Promise.all([
    prisma.$queryRaw<{ method: string; currency: string; amount: Prisma.Decimal; amountKhr: Prisma.Decimal; count: bigint }[]>`
      SELECT pm.method_name AS method, sp.currency_code AS currency, SUM(sp.amount) AS amount, SUM(sp.amount_khr) AS amountKhr, COUNT(*) AS count
      FROM sale_payments sp JOIN payment_methods pm ON pm.id = sp.payment_method_id JOIN sales s ON s.id = sp.sale_id
      WHERE s.sale_status <> 'VOIDED' AND (s.shift_id = ${row.id} OR (sp.received_by = ${row.userId} AND sp.paid_at >= ${row.openedAt} AND sp.paid_at <= ${end} AND sp.paid_at <> s.sold_at))
      GROUP BY pm.method_name, sp.currency_code ORDER BY amountKhr DESC`,
    drawerMovements(prisma, row.id),
    prisma.salesReturn.aggregate({ where: { status: "POSTED", createdBy: row.userId, returnedAt: { gte: row.openedAt, lte: end } }, _sum: { refundAmountKhr: true } }),
    prisma.sale.count({ where: { shiftId: row.id, saleStatus: "VOIDED" } }),
    prisma.$queryRaw<{ due: Prisma.Decimal | null }[]>`
      SELECT SUM(GREATEST(total_khr - refunded_amount_khr - paid_amount_khr, 0)) AS due FROM sales
      WHERE shift_id = ${row.id} AND sale_status NOT IN ('VOIDED', 'DRAFT')`,
  ]);
  return {
    ...base!,
    payments: payments.map((p) => ({ method: p.method, currencyCode: p.currency as CurrencyCode, amount: num(p.amount), amountKhr: num(p.amountKhr), count: Number(p.count) })),
    drawer: drawer.rows.map((d) => ({ type: d.type, direction: d.direction, currencyCode: d.currency as CurrencyCode, amount: num(D(d.amount)) })),
    returnsKhr: num(returns._sum.refundAmountKhr),
    voidedCount: voided,
    creditSalesKhr: num(credit[0]?.due ?? null),
  };
}

// ─── Operations ──────────────────────────────────────────────────────────────

/** `seesAll`: finance users see everyone's shifts; cashiers only their own. */
export async function listShifts(query: ShiftListQuery, actor: Actor, seesAll: boolean) {
  const { timezone } = await storeContext();
  const range = query.from || query.to ? resolveRange(query, timezone) : null;
  const where: Prisma.CashShiftWhereInput = {
    status: query.status,
    userId: seesAll ? (query.userId ?? undefined) : actor.userId,
    openedAt: range ? { gte: range.start, lt: range.endExclusive } : undefined,
  };
  const [rows, total] = await Promise.all([prisma.cashShift.findMany({ where, include: shiftInclude, orderBy: { openedAt: "desc" }, ...toSkipTake(query) }), prisma.cashShift.count({ where })]);
  return { data: await toShifts(rows), meta: buildPaginationMeta(query, total) };
}

/** The user's open shift, or null. */
export async function currentShift(userId: bigint) {
  const shift = await openShiftOf(prisma, userId);
  return shift ? shiftDetail(shift.id) : null;
}

export async function openShift(input: OpenShiftInput, actor: Actor) {
  const userId = actor.userId;
  const shiftId = await runInTransaction(async (tx) => {
    // Serialize per user so two tabs cannot open two shifts.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    const open = await openShiftOf(tx, userId);
    if (open) throw HttpError.conflict(`You already have an open shift (${open.shiftNo}). Close it first.`, "SHIFT_ALREADY_OPEN");
    const device = input.deviceUuid ? await tx.device.findUnique({ where: { deviceUuid: input.deviceUuid } }) : null;
    const { timezone } = await storeContext(tx);
    const shift = await tx.cashShift.create({
      data: {
        shiftNo: await nextDocumentNo(tx, "SHF", timezone),
        userId,
        deviceId: device?.id ?? null,
        openedAt: new Date(),
        openingFloatKhr: D(input.openingFloatKhr),
        openingFloatUsd: D(input.openingFloatUsd),
        openingNotes: input.notes ?? null,
      },
    });
    await audit(tx, { userId, action: "OPEN_SHIFT", entityType: "cash_shift", entityId: shift.id, newValues: input, ipAddress: actor.ip });
    return shift.id;
  });
  return shiftDetail(shiftId);
}

/** Pay-in (float top-up) or pay-out (e.g. paying a delivery driver) from the drawer during a shift. */
export async function recordShiftCash(input: ShiftCashInput, actor: Actor) {
  const userId = actor.userId;
  const shiftId = await runInTransaction(async (tx) => {
    const shift = await openShiftOf(tx, userId);
    if (!shift) throw HttpError.conflict("Open a shift first", "NO_OPEN_SHIFT");
    if (input.direction === "OUT") {
      const expected = await expectedCash(tx, shift);
      const available = input.currencyCode === "USD" ? expected.usd : expected.khr;
      if (available.lt(input.amount)) throw HttpError.badRequest(`The drawer should only hold ${available.toFixed(input.currencyCode === "USD" ? 2 : 0)} ${input.currencyCode}`, "INSUFFICIENT_CASH");
    }
    const account = await drawerAccount(tx, input.currencyCode);
    const amountKhr = toKhr(input.amount, await rateToKhr(tx, input.currencyCode));
    const row = await recordCash(tx, {
      cashAccountId: account.id,
      type: input.direction === "IN" ? "OTHER_IN" : "OTHER_OUT",
      direction: input.direction,
      amount: D(input.amount),
      currencyCode: input.currencyCode,
      amountKhr,
      referenceType: "SHIFT",
      referenceId: shift.id,
      description: `${shift.shiftNo}: ${input.description}`,
      userId,
      shiftId: shift.id,
    });
    await audit(tx, { userId, action: input.direction === "IN" ? "SHIFT_PAY_IN" : "SHIFT_PAY_OUT", entityType: "cash_shift", entityId: shift.id, newValues: { ...input, cashTransactionId: row?.id } });
    return shift.id;
  });
  return shiftDetail(shiftId);
}

/** Counts the drawer; the difference from expected is posted as over/short. `canCloseOthers`: managers. */
export async function closeShift(shiftId: bigint, input: CloseShiftInput, actor: Actor, canCloseOthers: boolean) {
  const userId = actor.userId;
  await runInTransaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM cash_shifts WHERE id = ${shiftId} FOR UPDATE`;
    const shift = await tx.cashShift.findUnique({ where: { id: shiftId } });
    if (!shift) throw HttpError.notFound("Shift not found");
    if (shift.userId !== userId && !canCloseOthers) throw HttpError.forbidden("Only a manager can close someone else's shift");
    if (shift.status !== "OPEN") throw HttpError.conflict("This shift is already closed", "SHIFT_CLOSED");

    const expected = await expectedCash(tx, shift);
    const counted = { khr: D(input.countedKhr), usd: D(input.countedUsd) };
    const diff = { khr: counted.khr.sub(expected.khr), usd: counted.usd.sub(expected.usd) };
    const usdRate = diff.usd.isZero() ? D(0) : await rateToKhr(tx, "USD");
    const differenceKhr = round2(diff.khr.add(diff.usd.mul(usdRate)));

    if (input.postDifference) {
      for (const [code, amount] of [
        ["KHR", diff.khr],
        ["USD", diff.usd],
      ] as const) {
        if (amount.isZero()) continue;
        const account = await drawerAccount(tx, code);
        const rate = code === "KHR" ? D(1) : usdRate;
        await recordCash(tx, {
          cashAccountId: account.id,
          type: amount.gt(0) ? "OTHER_IN" : "OTHER_OUT",
          direction: amount.gt(0) ? "IN" : "OUT",
          amount: amount.abs(),
          currencyCode: code,
          amountKhr: toKhr(amount.abs(), rate),
          referenceType: "SHIFT",
          referenceId: shift.id,
          description: `${shift.shiftNo}: cash ${amount.gt(0) ? "over" : "short"} at close`,
          userId,
          shiftId: shift.id,
        });
      }
    }
    await tx.cashShift.update({
      where: { id: shift.id },
      data: { status: "CLOSED", closedAt: new Date(), closedBy: userId, expectedKhr: round2(expected.khr), expectedUsd: expected.usd, countedKhr: counted.khr, countedUsd: counted.usd, differenceKhr, closingNotes: input.notes ?? null },
    });
    await audit(tx, { userId, action: "CLOSE_SHIFT", entityType: "cash_shift", entityId: shift.id, newValues: { expected, counted, differenceKhr, postDifference: input.postDifference }, ipAddress: actor.ip });
  });
  return shiftDetail(shiftId);
}
