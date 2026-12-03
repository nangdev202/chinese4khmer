import { PERMISSIONS, type Unit } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { HttpError } from "../../lib/http-error.js";
import { idParams, requiredText } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validation.middleware.js";

export const unitsRouter = Router();

const unitInclude = { _count: { select: { products: true } } } satisfies Prisma.UnitInclude;
type UnitRow = Prisma.UnitGetPayload<{ include: typeof unitInclude }>;
const toUnit = ({ _count, createdAt, ...rest }: UnitRow): Unit => ({ ...rest, productCount: _count.products, createdAt: createdAt.toISOString() });

const unitSchema = z.object({
  name: requiredText("Name", 40),
  shortName: requiredText("Short name", 10),
  allowsDecimal: z.boolean().optional(),
});

unitsRouter.get(
  "/",
  requirePermission(PERMISSIONS.PRODUCTS_READ),
  asyncHandler(async (_request, response) => {
    const rows = await prisma.unit.findMany({ include: unitInclude, orderBy: { name: "asc" } });
    response.json({ data: rows.map(toUnit) });
  }),
);

unitsRouter.post(
  "/",
  requirePermission(PERMISSIONS.PRODUCTS_WRITE),
  validate({ body: unitSchema }),
  asyncHandler(async (request, response) => {
    response.status(201).json({ data: toUnit(await prisma.unit.create({ data: request.body, include: unitInclude })) });
  }),
);

unitsRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.PRODUCTS_WRITE),
  validate({ params: idParams, body: unitSchema.partial() }),
  asyncHandler(async (request, response) => {
    response.json({ data: toUnit(await prisma.unit.update({ where: { id: request.params.id }, data: request.body, include: unitInclude })) });
  }),
);

unitsRouter.delete(
  "/:id",
  requirePermission(PERMISSIONS.PRODUCTS_WRITE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const count = await prisma.product.count({ where: { unitId: request.params.id } });
    if (count > 0) throw HttpError.conflict(`This unit is used by ${count} product(s).`, "UNIT_IN_USE");
    await prisma.unit.delete({ where: { id: request.params.id } });
    response.status(204).end();
  }),
);
