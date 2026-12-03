import type { FinanceSummary } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, num, rateToKhr, recordCash, round4, runInTransaction, storeContext, toKhr } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import type { Actor } from "../../lib/http.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { eachDay, resolveRange } from "../../lib/time.js";
import { cashAccountsWithBalances } from "../settings/settings.service.js";
import { toCashTransaction, transactionInclude } from "./finance.mapper.js";
import type { ManualInput, TransactionListQuery, TransferInput } from "./finance.schema.js";

export async function listTransactions(query: TransactionListQuery) {
  const { timezone } = await storeContext();
  const range = resolveRange(query, timezone);
  const where: Prisma.CashTransactionWhereInput = {
    cashAccountId: query.cashAccountId ?? undefined,
    transactionType: query.type,
    direction: query.direction,
    transactionAt: { gte: range.start, lt: range.endExclusive },
    description: query.search ? { contains: query.search } : undefined,
  };
  const [rows, total] = await Promise.all([
    prisma.cashTransaction.findMany({ where, include: transactionInclude, orderBy: [{ transactionAt: "desc" }, { id: "desc" }], ...toSkipTake(query) }),
    prisma.cashTransaction.count({ where }),
  ]);
  return { data: rows.map(toCashTransaction), meta: buildPaginationMeta(query, total) };
}

export async function financeSummary(query: { from?: string; to?: string }): Promise<FinanceSummary> {
  const { timezone } = await storeContext();
  const range = resolveRange(query, timezone);
  const where = { transactionAt: { gte: range.start, lt: range.endExclusive } };
  const [byType, daily, accounts] = await Promise.all([
    prisma.cashTransaction.groupBy({ by: ["transactionType", "direction"], where, _sum: { amountKhr: true } }),
    prisma.$queryRaw<{ day: string; direction: "IN" | "OUT"; total: Prisma.Decimal }[]>`
      SELECT DATE_FORMAT(DATE_ADD(transaction_at, INTERVAL ${range.offsetMinutes} MINUTE), '%Y-%m-%d') AS day, direction, SUM(amount_khr) AS total
      FROM cash_transactions WHERE transaction_at >= ${range.start} AND transaction_at < ${range.endExclusive}
      GROUP BY day, direction`,
    cashAccountsWithBalances(),
  ]);
  const inKhr = byType.filter((t) => t.direction === "IN").reduce((sum, t) => sum + num(t._sum.amountKhr), 0);
  const outKhr = byType.filter((t) => t.direction === "OUT").reduce((sum, t) => sum + num(t._sum.amountKhr), 0);
  return {
    from: range.from,
    to: range.to,
    inKhr,
    outKhr,
    netKhr: inKhr - outKhr,
    byType: byType.map((t) => ({ type: t.transactionType, direction: t.direction, amountKhr: num(t._sum.amountKhr) })).sort((a, b) => b.amountKhr - a.amountKhr),
    daily: eachDay(range.from, range.to).map((date) => ({
      date,
      inKhr: num(daily.find((d) => d.day === date && d.direction === "IN")?.total),
      outKhr: num(daily.find((d) => d.day === date && d.direction === "OUT")?.total),
    })),
    accounts,
  };
}

/** Opening balances, owner deposits, withdrawals and other cash not tied to a document. */
export async function recordManualTransaction(input: ManualInput, actor: Actor) {
  const type = input.type ?? (input.direction === "IN" ? "OTHER_IN" : "OTHER_OUT");
  if ((type === "OPENING" || type === "OTHER_IN") !== (input.direction === "IN")) throw HttpError.badRequest("That type does not match the direction", "INVALID_TYPE");
  await runInTransaction(async (tx) => {
    const account = await tx.cashAccount.findUnique({ where: { id: input.cashAccountId } });
    if (!account || !account.isActive) throw HttpError.badRequest("Choose an active account", "INVALID_CASH_ACCOUNT");
    const amountKhr = toKhr(input.amount, await rateToKhr(tx, account.currencyCode));
    const row = await recordCash(tx, { cashAccountId: account.id, type, direction: input.direction, amount: D(input.amount), currencyCode: account.currencyCode, amountKhr, description: input.description, userId: actor.userId });
    await audit(tx, { userId: actor.userId, action: "CASH_" + input.direction, entityType: "cash_transaction", entityId: row?.id ?? null, newValues: input, ipAddress: actor.ip });
  });
  return cashAccountsWithBalances();
}

/** Moves money between accounts (e.g. banking the cash drawer), converting through KHR if currencies differ. */
export async function transfer(input: TransferInput, actor: Actor) {
  if (input.fromAccountId === input.toAccountId) throw HttpError.badRequest("Choose two different accounts", "INVALID_TRANSFER");
  await runInTransaction(async (tx) => {
    const [from, to] = await Promise.all([tx.cashAccount.findUnique({ where: { id: input.fromAccountId } }), tx.cashAccount.findUnique({ where: { id: input.toAccountId } })]);
    if (!from?.isActive || !to?.isActive) throw HttpError.badRequest("Choose two active accounts", "INVALID_CASH_ACCOUNT");
    const amountKhr = toKhr(input.amount, await rateToKhr(tx, from.currencyCode));
    const toAmount = round4(amountKhr.div(await rateToKhr(tx, to.currencyCode)));
    const note = input.description || `Transfer ${from.accountName} → ${to.accountName}`;
    const key = `transfer:${Date.now()}:${actor.userId}`;
    await recordCash(tx, { cashAccountId: from.id, type: "OTHER_OUT", direction: "OUT", amount: D(input.amount), currencyCode: from.currencyCode, amountKhr, referenceType: "TRANSFER", description: note, userId: actor.userId, idempotencyKey: `${key}:out` });
    await recordCash(tx, { cashAccountId: to.id, type: "OTHER_IN", direction: "IN", amount: toAmount, currencyCode: to.currencyCode, amountKhr, referenceType: "TRANSFER", description: note, userId: actor.userId, idempotencyKey: `${key}:in` });
    await audit(tx, { userId: actor.userId, action: "TRANSFER", entityType: "cash_account", entityId: from.id, newValues: input, ipAddress: actor.ip });
  });
  return cashAccountsWithBalances();
}
