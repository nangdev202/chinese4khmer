import { PERMISSIONS, type Customer } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, paginationQuerySchema, toSkipTake } from "../../lib/pagination.js";
import { idParams, optionalEmail, optionalText, requiredText, searchText } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";

export const customersRouter = Router();

const customerSchema = z.object({
  firstName: requiredText("First name", 60),
  lastName: requiredText("Last name", 60),
  email: optionalEmail,
  phone: optionalText(40),
  address: optionalText(300),
  notes: optionalText(1000),
});
const listSchema = paginationQuerySchema.extend({ search: searchText });

type CustomerRow = Prisma.CustomerGetPayload<object>;

/** Adds lifetime sale count and spend (completed sales only). */
async function withTotals(rows: CustomerRow[]): Promise<Customer[]> {
  if (rows.length === 0) return [];
  const totals = await prisma.sale.groupBy({
    by: ["customerId"],
    where: { customerId: { in: rows.map((row) => row.id) }, status: "COMPLETED" },
    _count: { _all: true },
    _sum: { total: true },
  });
  const byId = new Map(totals.map((t) => [t.customerId, t]));
  return rows.map(({ createdAt, updatedAt, ...rest }) => ({
    ...rest,
    saleCount: byId.get(rest.id)?._count._all ?? 0,
    totalSpent: byId.get(rest.id)?._sum.total?.toNumber() ?? 0,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  }));
}

customersRouter.get(
  "/",
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  validate({ query: listSchema }),
  asyncHandler(async (request, response) => {
    const query = queryOf<z.infer<typeof listSchema>>(request);
    const terms = query.search?.split(/\s+/).filter(Boolean) ?? [];
    const where: Prisma.CustomerWhereInput = terms.length
      ? {
          AND: terms.map((term) => ({
            OR: [
              { firstName: { contains: term, mode: "insensitive" } },
              { lastName: { contains: term, mode: "insensitive" } },
              { email: { contains: term, mode: "insensitive" } },
              { phone: { contains: term } },
            ],
          })),
        }
      : {};
    const [rows, total] = await prisma.$transaction([
      prisma.customer.findMany({ where, orderBy: [{ firstName: "asc" }, { lastName: "asc" }], ...toSkipTake(query) }),
      prisma.customer.count({ where }),
    ]);
    response.json({ data: await withTotals(rows), meta: buildPaginationMeta(query, total) });
  }),
);

customersRouter.get(
  "/:id",
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const row = await prisma.customer.findUnique({ where: { id: request.params.id } });
    if (!row) throw HttpError.notFound("Customer not found");
    response.json({ data: (await withTotals([row]))[0] });
  }),
);

customersRouter.post(
  "/",
  requirePermission(PERMISSIONS.CUSTOMERS_WRITE),
  validate({ body: customerSchema }),
  asyncHandler(async (request, response) => {
    const row = await prisma.customer.create({ data: request.body });
    response.status(201).json({ data: (await withTotals([row]))[0] });
  }),
);

customersRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.CUSTOMERS_WRITE),
  validate({ params: idParams, body: customerSchema.partial() }),
  asyncHandler(async (request, response) => {
    const row = await prisma.customer.update({ where: { id: request.params.id }, data: request.body });
    response.json({ data: (await withTotals([row]))[0] });
  }),
);

customersRouter.delete(
  "/:id",
  requirePermission(PERMISSIONS.CUSTOMERS_WRITE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const count = await prisma.sale.count({ where: { customerId: request.params.id } });
    if (count > 0) throw HttpError.conflict(`This customer has ${count} sale(s) on record and cannot be deleted.`, "CUSTOMER_IN_USE");
    await prisma.customer.delete({ where: { id: request.params.id } });
    response.status(204).end();
  }),
);
