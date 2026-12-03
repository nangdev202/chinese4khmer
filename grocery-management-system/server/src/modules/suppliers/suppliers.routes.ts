import { PERMISSIONS, type Supplier } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, paginationQuerySchema, toSkipTake } from "../../lib/pagination.js";
import { booleanQuery, idParams, optionalEmail, optionalText, requiredText, searchText } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";

export const suppliersRouter = Router();

const supplierInclude = { _count: { select: { purchases: true } } } satisfies Prisma.SupplierInclude;
type SupplierRow = Prisma.SupplierGetPayload<{ include: typeof supplierInclude }>;
const toSupplier = ({ _count, createdAt, updatedAt, ...rest }: SupplierRow): Supplier => ({
  ...rest,
  purchaseCount: _count.purchases,
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
});

const supplierSchema = z.object({
  name: requiredText("Name", 120),
  contactName: optionalText(120),
  email: optionalEmail,
  phone: optionalText(40),
  address: optionalText(300),
  isActive: z.boolean().optional(),
});
const listSchema = paginationQuerySchema.extend({ search: searchText, active: booleanQuery });

suppliersRouter.get(
  "/",
  requirePermission(PERMISSIONS.SUPPLIERS_READ, PERMISSIONS.PURCHASES_READ),
  validate({ query: listSchema }),
  asyncHandler(async (request, response) => {
    const query = queryOf<z.infer<typeof listSchema>>(request);
    const where: Prisma.SupplierWhereInput = {
      ...(query.active !== undefined ? { isActive: query.active } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { contactName: { contains: query.search, mode: "insensitive" } },
              { email: { contains: query.search, mode: "insensitive" } },
              { phone: { contains: query.search } },
            ],
          }
        : {}),
    };
    const [rows, total] = await prisma.$transaction([
      prisma.supplier.findMany({ where, include: supplierInclude, orderBy: { name: "asc" }, ...toSkipTake(query) }),
      prisma.supplier.count({ where }),
    ]);
    response.json({ data: rows.map(toSupplier), meta: buildPaginationMeta(query, total) });
  }),
);

suppliersRouter.get(
  "/:id",
  requirePermission(PERMISSIONS.SUPPLIERS_READ),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const row = await prisma.supplier.findUnique({ where: { id: request.params.id }, include: supplierInclude });
    if (!row) throw HttpError.notFound("Supplier not found");
    response.json({ data: toSupplier(row) });
  }),
);

suppliersRouter.post(
  "/",
  requirePermission(PERMISSIONS.SUPPLIERS_WRITE),
  validate({ body: supplierSchema }),
  asyncHandler(async (request, response) => {
    response.status(201).json({ data: toSupplier(await prisma.supplier.create({ data: request.body, include: supplierInclude })) });
  }),
);

suppliersRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.SUPPLIERS_WRITE),
  validate({ params: idParams, body: supplierSchema.partial() }),
  asyncHandler(async (request, response) => {
    response.json({ data: toSupplier(await prisma.supplier.update({ where: { id: request.params.id }, data: request.body, include: supplierInclude })) });
  }),
);

suppliersRouter.delete(
  "/:id",
  requirePermission(PERMISSIONS.SUPPLIERS_WRITE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const count = await prisma.purchase.count({ where: { supplierId: request.params.id } });
    if (count > 0) throw HttpError.conflict(`This supplier has ${count} purchase(s). Deactivate it instead.`, "SUPPLIER_IN_USE");
    await prisma.supplier.delete({ where: { id: request.params.id } });
    response.status(204).end();
  }),
);
