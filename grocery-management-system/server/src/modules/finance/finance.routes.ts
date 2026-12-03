import { PERMISSIONS, type FinanceSummary } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { buildPaginationMeta, paginationQuerySchema, toSkipTake } from "../../lib/pagination.js";
import { dateRangeQuery, eachDay, formatDay, searchText, type DateRangeQuery } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";

export const financeRouter = Router();
financeRouter.use(requirePermission(PERMISSIONS.FINANCE_READ));

const listSchema = z.intersection(
  paginationQuerySchema.extend({ type: z.enum(["INCOME", "EXPENSE"]).optional(), search: searchText }),
  dateRangeQuery,
);

financeRouter.get(
  "/transactions",
  validate({ query: listSchema }),
  asyncHandler(async (request, response) => {
    const query = queryOf<z.infer<typeof listSchema>>(request);
    const where: Prisma.FinanceTransactionWhereInput = {
      occurredAt: { gte: query.start, lt: query.endExclusive },
      ...(query.type ? { type: query.type } : {}),
      ...(query.search ? { description: { contains: query.search, mode: "insensitive" } } : {}),
    };
    const [rows, total] = await prisma.$transaction([
      prisma.financeTransaction.findMany({ where, orderBy: { occurredAt: "desc" }, ...toSkipTake(query) }),
      prisma.financeTransaction.count({ where }),
    ]);
    response.json({
      data: rows.map((row) => ({ ...row, occurredAt: row.occurredAt.toISOString(), createdAt: undefined })),
      meta: buildPaginationMeta(query, total),
    });
  }),
);

financeRouter.get(
  "/summary",
  validate({ query: dateRangeQuery }),
  asyncHandler(async (request, response) => {
    const range = queryOf<DateRangeQuery>(request);
    const rows = await prisma.financeTransaction.findMany({
      where: { occurredAt: { gte: range.start, lt: range.endExclusive } },
      select: { type: true, amount: true, occurredAt: true },
    });

    // Group by local calendar day in the API's timezone.
    const days = new Map(eachDay(range.start, range.endExclusive).map((date) => [date, { date, income: 0, expense: 0 }]));
    let income = 0;
    let expense = 0;
    for (const row of rows) {
      const amount = row.amount.toNumber();
      const bucket = days.get(formatDay(row.occurredAt));
      if (row.type === "INCOME") {
        income += amount;
        if (bucket) bucket.income += amount;
      } else {
        expense += amount;
        if (bucket) bucket.expense += amount;
      }
    }
    const round = (value: number) => Math.round(value * 100) / 100;
    const body: FinanceSummary = {
      income: round(income),
      expense: round(expense),
      net: round(income - expense),
      byDay: [...days.values()].map((d) => ({ date: d.date, income: round(d.income), expense: round(d.expense) })),
    };
    response.json({ data: body, range: { from: range.from, to: range.to } });
  }),
);
