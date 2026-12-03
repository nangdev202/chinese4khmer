import { PERMISSIONS, type Product, type StockStatus } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { applyStockChange } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, paginationQuerySchema, toSkipTake } from "../../lib/pagination.js";
import { booleanQuery, idParams, money, optionalText, requiredText, searchText } from "../../lib/validators.js";
import { currentUser, requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";

export const productsRouter = Router();

export const productInclude = {
  category: { select: { id: true, name: true } },
  unit: { select: { id: true, name: true, shortName: true, allowsDecimal: true } },
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export function stockStatusOf(stock: Prisma.Decimal, reorderLevel: Prisma.Decimal): StockStatus {
  if (stock.lte(0)) return "out_of_stock";
  if (stock.lte(reorderLevel)) return "low_stock";
  return "in_stock";
}

export function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    description: row.description,
    costPrice: row.costPrice.toNumber(),
    salePrice: row.salePrice.toNumber(),
    taxRate: row.taxRate.toNumber(),
    stockQuantity: row.stockQuantity.toNumber(),
    reorderLevel: row.reorderLevel.toNumber(),
    isActive: row.isActive,
    stockStatus: stockStatusOf(row.stockQuantity, row.reorderLevel),
    category: row.category,
    unit: row.unit,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const productSchema = z.object({
  sku: requiredText("SKU", 40).transform((value) => value.toUpperCase()),
  barcode: optionalText(64),
  name: requiredText("Name", 120),
  description: optionalText(1000),
  costPrice: money("Cost price"),
  salePrice: money("Sale price"),
  taxRate: z.coerce.number().min(0).max(1, "Tax rate is a fraction, e.g. 0.07 for 7%").optional(),
  reorderLevel: z.coerce.number().min(0).max(99_999_999).optional(),
  isActive: z.boolean().optional(),
  categoryId: z.string().min(1, "Category is required"),
  unitId: z.string().min(1, "Unit is required"),
});

const createSchema = productSchema.extend({ openingStock: z.coerce.number().min(0).max(99_999_999).optional() });

const listSchema = paginationQuerySchema.extend({
  search: searchText,
  categoryId: z.string().optional(),
  stock: z.enum(["all", "in_stock", "low_stock", "out_of_stock"]).default("all"),
  active: booleanQuery,
  sort: z.enum(["name", "sku", "stock", "price", "updated"]).default("name"),
});

type ListQuery = z.infer<typeof listSchema>;

/** Low-stock filtering compares two columns, which Prisma's where API cannot express; resolve ids with SQL. */
async function idsByStockStatus(status: "in_stock" | "low_stock" | "out_of_stock") {
  const rows =
    status === "out_of_stock"
      ? await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Product" WHERE "stockQuantity" <= 0`
      : status === "low_stock"
        ? await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Product" WHERE "stockQuantity" > 0 AND "stockQuantity" <= "reorderLevel"`
        : await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Product" WHERE "stockQuantity" > "reorderLevel"`;
  return rows.map((row) => row.id);
}

const sortOrder: Record<ListQuery["sort"], Prisma.ProductOrderByWithRelationInput> = {
  name: { name: "asc" },
  sku: { sku: "asc" },
  stock: { stockQuantity: "asc" },
  price: { salePrice: "desc" },
  updated: { updatedAt: "desc" },
};

productsRouter.get(
  "/",
  requirePermission(PERMISSIONS.PRODUCTS_READ, PERMISSIONS.SALES_CREATE),
  validate({ query: listSchema }),
  asyncHandler(async (request, response) => {
    const query = queryOf<ListQuery>(request);
    const where: Prisma.ProductWhereInput = {
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.active !== undefined ? { isActive: query.active } : {}),
      ...(query.stock !== "all" ? { id: { in: await idsByStockStatus(query.stock) } } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { sku: { contains: query.search, mode: "insensitive" } },
              { barcode: query.search },
            ],
          }
        : {}),
    };
    const [rows, total] = await prisma.$transaction([
      prisma.product.findMany({ where, include: productInclude, orderBy: [sortOrder[query.sort], { name: "asc" }], ...toSkipTake(query) }),
      prisma.product.count({ where }),
    ]);
    response.json({ data: rows.map(toProduct), meta: buildPaginationMeta(query, total) });
  }),
);

/** Exact barcode or SKU match, used by the POS scanner. */
productsRouter.get(
  "/lookup/:code",
  requirePermission(PERMISSIONS.PRODUCTS_READ, PERMISSIONS.SALES_CREATE),
  asyncHandler(async (request, response) => {
    const code = String(request.params.code).trim();
    const row = await prisma.product.findFirst({
      where: { isActive: true, OR: [{ barcode: code }, { sku: code.toUpperCase() }] },
      include: productInclude,
    });
    if (!row) throw HttpError.notFound(`No active product with barcode or SKU "${code}"`);
    response.json({ data: toProduct(row) });
  }),
);

productsRouter.get(
  "/:id",
  requirePermission(PERMISSIONS.PRODUCTS_READ),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const row = await prisma.product.findUnique({ where: { id: request.params.id }, include: productInclude });
    if (!row) throw HttpError.notFound("Product not found");
    response.json({ data: toProduct(row) });
  }),
);

productsRouter.post(
  "/",
  requirePermission(PERMISSIONS.PRODUCTS_WRITE),
  validate({ body: createSchema }),
  asyncHandler(async (request, response) => {
    const { openingStock, ...data } = request.body as z.infer<typeof createSchema>;
    const userId = currentUser(request).id;
    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({ data });
      if (openingStock && openingStock > 0) {
        await applyStockChange(tx, { productId: created.id, quantity: openingStock, type: "ADJUSTMENT", note: "Opening stock", userId });
      }
      return tx.product.findUniqueOrThrow({ where: { id: created.id }, include: productInclude });
    });
    response.status(201).json({ data: toProduct(row) });
  }),
);

productsRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.PRODUCTS_WRITE),
  validate({ params: idParams, body: productSchema.partial() }),
  asyncHandler(async (request, response) => {
    // Stock is never edited directly; use inventory adjustments so the ledger stays complete.
    const row = await prisma.product.update({ where: { id: request.params.id }, data: request.body, include: productInclude });
    response.json({ data: toProduct(row) });
  }),
);

productsRouter.delete(
  "/:id",
  requirePermission(PERMISSIONS.PRODUCTS_WRITE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const usage = await prisma.product.findUnique({
      where: { id: request.params.id },
      select: { _count: { select: { saleItems: true, purchaseItems: true } } },
    });
    if (!usage) throw HttpError.notFound("Product not found");
    if (usage._count.saleItems + usage._count.purchaseItems > 0) {
      throw HttpError.conflict("This product appears on sales or purchases. Deactivate it instead.", "PRODUCT_IN_USE");
    }
    await prisma.$transaction([
      prisma.inventoryMovement.deleteMany({ where: { productId: request.params.id } }),
      prisma.product.delete({ where: { id: request.params.id } }),
    ]);
    response.status(204).end();
  }),
);
