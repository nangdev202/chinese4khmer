import type { CashTransaction, CurrencyCode } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { num } from "../../lib/db.js";

export const transactionInclude = { cashAccount: { select: { id: true, accountName: true } }, creator: { select: { fullName: true } } } satisfies Prisma.CashTransactionInclude;

export const toCashTransaction = (row: Prisma.CashTransactionGetPayload<{ include: typeof transactionInclude }>): CashTransaction => ({
  id: row.id.toString(),
  account: { id: row.cashAccount.id.toString(), name: row.cashAccount.accountName },
  type: row.transactionType,
  direction: row.direction,
  amount: num(row.amount),
  currencyCode: row.currencyCode as CurrencyCode,
  amountKhr: num(row.amountKhr),
  description: row.description,
  referenceType: row.referenceType,
  referenceId: row.referenceId?.toString() ?? null,
  transactionAt: row.transactionAt.toISOString(),
  createdBy: row.creator.fullName,
});
