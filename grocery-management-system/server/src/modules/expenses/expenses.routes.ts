import { EXPENSE_CATEGORIES, PERMISSIONS, type Expense } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { personName } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, paginationQuerySchema, toSkipTake } from "../../lib/pagination.js";
import { addDays, idParams, money, requiredText, searchText } from "../../lib/validators.js";
import { currentUser, requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";

export const expensesRouter = Router();

const expenseInclude = { user: { select: { id: true, firstName: true, lastName: true } } } satisfies Prisma.ExpenseInclude;
type ExpenseRow = Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>;

const toExpense = (row: ExpenseRow): Expense => ({
  id: row.id,
  description: row.description,
  category: row.category,
  amount: row.amount.toNumber(),
  spentAt: row.spentAt.toISOString(),
  user: row.user ? { id: row.user.id, name: personName(row.user)! } : null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const expenseSchema = z.object({
  description: requiredText("Description", 200),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: money().refine((value) => value > 0, "Amount must be greater than 0"),
  spentAt: z.iso.date().transform((value) => new Date(`${value}T12:00:00`)).optional(),
});
type ExpenseBody = z.infer<typeof expenseSchema>;

const listSchema = paginationQuerySchema.extend({
  search: searchText,
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

expensesRouter.get(
  "/",
  requirePermission(PERMISSIONS.EXPENSES_READ),
  validate({ query: listSchema }),
  asyncHandler(async (request, response) => {
    const query = queryOf<z.infer<typeof listSchema>>(request);
    const where: Prisma.ExpenseWhereInput = {
      ...(query.category ? { category: query.category } : {}),
      ...(query.search ? { description: { contains: query.search, mode: "insensitive" } } : {}),
      ...(query.from || query.to
        ? {
            spentAt: {
              ...(query.from ? { gte: new Date(`${query.from}T00:00:00`) } : {}),
              ...(query.to ? { lt: addDays(new Date(`${query.to}T00:00:00`), 1) } : {}),
            },
          }
        : {}),
    };
    const [rows, total, sum] = await prisma.$transaction([
      prisma.expense.findMany({ where, include: expenseInclude, orderBy: { spentAt: "desc" }, ...toSkipTake(query) }),
      prisma.expense.count({ where }),
      prisma.expense.aggregate({ where, _sum: { amount: true } }),
    ]);
    response.json({ data: rows.map(toExpense), meta: { ...buildPaginationMeta(query, total), totalAmount: sum._sum.amount?.toNumber() ?? 0 } });
  }),
);

/** Every expense has a matching finance transaction, kept in sync on create, update, and delete. */
expensesRouter.post(
  "/",
  requirePermission(PERMISSIONS.EXPENSES_WRITE),
  validate({ body: expenseSchema }),
  asyncHandler(async (request, response) => {
    const body = request.body as ExpenseBody;
    const row = await prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({ data: { ...body, userId: currentUser(request).id }, include: expenseInclude });
      await tx.financeTransaction.create({
        data: { type: "EXPENSE", description: `${expense.category}: ${expense.description}`, amount: expense.amount, sourceType: "Expense", sourceId: expense.id, occurredAt: expense.spentAt },
      });
      return expense;
    });
    response.status(201).json({ data: toExpense(row) });
  }),
);

expensesRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.EXPENSES_WRITE),
  validate({ params: idParams, body: expenseSchema.partial() }),
  asyncHandler(async (request, response) => {
    const row = await prisma.$transaction(async (tx) => {
      const expense = await tx.expense.update({ where: { id: request.params.id }, data: request.body, include: expenseInclude });
      await tx.financeTransaction.updateMany({
        where: { sourceType: "Expense", sourceId: expense.id },
        data: { description: `${expense.category}: ${expense.description}`, amount: expense.amount, occurredAt: expense.spentAt },
      });
      return expense;
    });
    response.json({ data: toExpense(row) });
  }),
);

expensesRouter.delete(
  "/:id",
  requirePermission(PERMISSIONS.EXPENSES_WRITE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.expense.findUnique({ where: { id: request.params.id } });
      if (!existing) throw HttpError.notFound("Expense not found");
      await tx.financeTransaction.deleteMany({ where: { sourceType: "Expense", sourceId: existing.id } });
      await tx.expense.delete({ where: { id: existing.id } });
    });
    response.status(204).end();
  }),
);
