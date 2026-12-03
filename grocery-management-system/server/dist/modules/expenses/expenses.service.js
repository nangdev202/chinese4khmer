import { prisma } from "../../config/database.js";
import { audit, D, nextDocumentNo, num, rateToKhr, recordCash, resolvePayment, runInTransaction, storeContext, toKhr } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { resolveRange } from "../../lib/time.js";
import { expenseInclude, toExpense, toExpenseCategory } from "./expenses.mapper.js";
// ─── Categories ──────────────────────────────────────────────────────────────
export async function listExpenseCategories() {
    return (await prisma.expenseCategory.findMany({ orderBy: { categoryName: "asc" } })).map(toExpenseCategory);
}
export async function createExpenseCategory(input) {
    return toExpenseCategory(await prisma.expenseCategory.create({ data: { categoryName: input.name, description: input.description ?? null, isActive: input.isActive ?? true } }));
}
export async function updateExpenseCategory(id, input) {
    return toExpenseCategory(await prisma.expenseCategory.update({ where: { id }, data: { categoryName: input.name, description: input.description, isActive: input.isActive } }));
}
// ─── Expenses ────────────────────────────────────────────────────────────────
export async function listExpenses(query) {
    const { timezone } = await storeContext();
    const range = resolveRange(query, timezone);
    const where = {
        status: query.status === "all" ? undefined : query.status,
        expenseCategoryId: query.categoryId ?? undefined,
        expenseDate: { gte: range.start, lt: range.endExclusive },
        OR: query.search ? [{ description: { contains: query.search } }, { expenseNo: { contains: query.search } }] : undefined,
    };
    const [rows, total, sum] = await Promise.all([
        prisma.expense.findMany({ where, include: expenseInclude, orderBy: [{ expenseDate: "desc" }, { id: "desc" }], ...toSkipTake(query) }),
        prisma.expense.count({ where }),
        prisma.expense.aggregate({ where: { ...where, status: "POSTED" }, _sum: { amountKhr: true } }),
    ]);
    return { data: rows.map(toExpense), meta: { ...buildPaginationMeta(query, total), totalKhr: num(sum._sum.amountKhr) } };
}
/** Records an expense paid out of a cash account (converted to KHR at the expense date's rate). */
export async function createExpense(input, actor) {
    const row = await runInTransaction(async (tx) => {
        const { timezone } = await storeContext(tx);
        const category = await tx.expenseCategory.findUnique({ where: { id: input.expenseCategoryId } });
        if (!category || !category.isActive)
            throw HttpError.badRequest("Choose an active expense category", "INVALID_CATEGORY");
        const { method, account } = await resolvePayment(tx, input.paymentMethodId, input.currencyCode, input.cashAccountId);
        const expenseDate = resolveRange({ from: input.expenseDate, to: input.expenseDate }, timezone).start;
        const exchangeRate = await rateToKhr(tx, input.currencyCode, new Date(Math.min(Date.now(), expenseDate.getTime() + 86_399_000)));
        const amountKhr = toKhr(input.amount, exchangeRate);
        const expense = await tx.expense.create({
            data: {
                expenseNo: await nextDocumentNo(tx, "EXP", timezone),
                expenseCategoryId: category.id,
                cashAccountId: account.id,
                paymentMethodId: method.id,
                expenseDate,
                description: input.description,
                amount: D(input.amount),
                currencyCode: input.currencyCode,
                exchangeRateToKhr: exchangeRate,
                amountKhr,
                createdBy: actor.userId,
            },
            include: expenseInclude,
        });
        await recordCash(tx, {
            cashAccountId: account.id,
            type: "EXPENSE",
            direction: "OUT",
            amount: D(input.amount),
            currencyCode: input.currencyCode,
            amountKhr,
            referenceType: "EXPENSE",
            referenceId: expense.id,
            description: `${category.categoryName}: ${input.description}`,
            userId: actor.userId,
            at: expenseDate,
        });
        return expense;
    });
    return toExpense(row);
}
export async function updateExpense(id, input) {
    return toExpense(await prisma.expense.update({ where: { id }, data: { expenseCategoryId: input.expenseCategoryId, description: input.description }, include: expenseInclude }));
}
/** Voids an expense and puts the money back into its account (the original cash entry stays). */
export async function voidExpense(id, reason, actor) {
    const row = await runInTransaction(async (tx) => {
        const result = await tx.expense.updateMany({ where: { id, status: "POSTED" }, data: { status: "VOIDED", voidedAt: new Date(), voidReason: reason } });
        if (result.count === 0)
            throw HttpError.conflict("This expense is already voided", "INVALID_STATUS");
        const expense = await tx.expense.findUniqueOrThrow({ where: { id }, include: expenseInclude });
        await recordCash(tx, {
            cashAccountId: expense.cashAccountId,
            type: "OTHER_IN",
            direction: "IN",
            amount: expense.amount,
            currencyCode: expense.currencyCode,
            amountKhr: expense.amountKhr,
            referenceType: "EXPENSE_VOID",
            referenceId: expense.id,
            description: `Void ${expense.expenseNo}: ${reason}`,
            userId: actor.userId,
        });
        await audit(tx, { userId: actor.userId, action: "VOID", entityType: "expense", entityId: expense.id, newValues: { reason }, ipAddress: actor.ip });
        return expense;
    });
    return toExpense(row);
}
//# sourceMappingURL=expenses.service.js.map