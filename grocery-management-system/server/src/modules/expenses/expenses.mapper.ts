import type { CurrencyCode, Expense, ExpenseCategory } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { num } from "../../lib/db.js";

export const expenseInclude = {
  category: { select: { id: true, categoryName: true } },
  cashAccount: { select: { id: true, accountName: true } },
  paymentMethod: { select: { id: true, methodName: true } },
  creator: { select: { fullName: true } },
} satisfies Prisma.ExpenseInclude;

export const toExpenseCategory = (row: Prisma.ExpenseCategoryGetPayload<object>): ExpenseCategory => ({
  id: row.id.toString(),
  name: row.categoryName,
  description: row.description,
  isActive: row.isActive,
});

export const toExpense = (row: Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>): Expense => ({
  id: row.id.toString(),
  expenseNo: row.expenseNo,
  category: { id: row.category.id.toString(), name: row.category.categoryName },
  cashAccount: { id: row.cashAccount.id.toString(), name: row.cashAccount.accountName },
  paymentMethod: { id: row.paymentMethod.id.toString(), name: row.paymentMethod.methodName },
  expenseDate: row.expenseDate.toISOString(),
  description: row.description,
  amount: num(row.amount),
  currencyCode: row.currencyCode as CurrencyCode,
  exchangeRate: num(row.exchangeRateToKhr),
  amountKhr: num(row.amountKhr),
  status: row.status,
  voidReason: row.voidReason,
  createdBy: row.creator.fullName,
  createdAt: row.createdAt.toISOString(),
});
