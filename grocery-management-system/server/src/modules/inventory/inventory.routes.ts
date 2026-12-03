import { PERMISSIONS, type InventoryMovement } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { applyStockChange, personName } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, paginationQuerySchema, toSkipTake } from "../../lib/pagination.js";
import { optionalText } from "../../lib/validators.js";
import { currentUser, requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";

export const inventoryRouter = Router();

const movementInclude = {
  product: { select: { id: true, name: true, sku: true, unit: { select: { shortName: true } } } },
  user: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.InventoryMovementInclude;

type MovementRow = Prisma.InventoryMovementGetPayload<{ include: typeof movementInclude }>;

const toMovement = (row: MovementRow): InventoryMovement => ({
  id: row.id,
  type: row.type,
  quantity: row.quantity.toNumber(),
  balanceAfter: row.balanceAfter.toNumber(),
  referenceType: row.referenceType,
  referenceId: row.referenceId,
  note: row.note,
  createdAt: row.createdAt.toISOString(),
  product: { id: row.product.id, name: row.product.name, sku: row.product.sku, unit: row.product.unit.shortName },
  user: row.user ? { id: row.user.id, name: personName(row.user)! } : null,
});

const listSchema = paginationQuerySchema.extend({
  productId: z.string().optional(),
  type: z.enum(["PURCHASE", "SALE", "SALE_RETURN", "PURCHASE_RETURN", "ADJUSTMENT", "DAMAGE"]).optional(),
});

const adjustmentSchema = z
  .object({
    productId: z.string().min(1, "Product is required"),
    type: z.enum(["ADJUSTMENT", "DAMAGE"]),
    quantity: z.coerce.number().refine((value) => value !== 0, "Quantity cannot be 0").refine((value) => Math.abs(value) <= 99_999_999, "Quantity is too large"),
    note: optionalText(300),
  })
  .refine((value) => value.type !== "DAMAGE" || value.quantity > 0, { path: ["quantity"], message: "Enter the amount written off as a positive number" });

inventoryRouter.get(
  "/movements",
  requirePermission(PERMISSIONS.INVENTORY_READ),
  validate({ query: listSchema }),
  asyncHandler(async (request, response) => {
    const query = queryOf<z.infer<typeof listSchema>>(request);
    const where: Prisma.InventoryMovementWhereInput = {
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.type ? { type: query.type } : {}),
    };
    const [rows, total] = await prisma.$transaction([
      prisma.inventoryMovement.findMany({ where, include: movementInclude, orderBy: { createdAt: "desc" }, ...toSkipTake(query) }),
      prisma.inventoryMovement.count({ where }),
    ]);
    response.json({ data: rows.map(toMovement), meta: buildPaginationMeta(query, total) });
  }),
);

inventoryRouter.post(
  "/adjustments",
  requirePermission(PERMISSIONS.INVENTORY_ADJUST),
  validate({ body: adjustmentSchema }),
  asyncHandler(async (request, response) => {
    const body = request.body as z.infer<typeof adjustmentSchema>;
    const product = await prisma.product.findUnique({ where: { id: body.productId }, include: { unit: true } });
    if (!product) throw HttpError.notFound("Product not found");
    if (!product.unit.allowsDecimal && !Number.isInteger(body.quantity)) {
      throw HttpError.badRequest(`"${product.name}" is counted in whole ${product.unit.name.toLowerCase()} units`, "WHOLE_UNITS_ONLY");
    }

    const change = body.type === "DAMAGE" ? -body.quantity : body.quantity;
    const movement = await prisma.$transaction(async (tx) => {
      const created = await applyStockChange(tx, {
        productId: body.productId,
        quantity: change,
        type: body.type,
        note: body.note,
        userId: currentUser(request).id,
        preventNegative: true,
      });
      return tx.inventoryMovement.findUniqueOrThrow({ where: { id: created!.id }, include: movementInclude });
    });
    response.status(201).json({ data: toMovement(movement) });
  }),
);
