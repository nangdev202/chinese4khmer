import { PERMISSIONS, type Purchase, type PurchaseStatus } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { applyStockChange, nextReference, personName, roundMoney, type Tx } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, paginationQuerySchema, toSkipTake } from "../../lib/pagination.js";
import { idParams, money, optionalText, quantity, searchText } from "../../lib/validators.js";
import { currentUser, requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";

export const purchasesRouter = Router();

const purchaseInclude = {
  supplier: { select: { id: true, name: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
  _count: { select: { items: true } },
} satisfies Prisma.PurchaseInclude;

const detailInclude = {
  ...purchaseInclude,
  items: { include: { product: { select: { id: true, name: true, sku: true, unit: { select: { shortName: true } } } } }, orderBy: { id: "asc" } },
} satisfies Prisma.PurchaseInclude;

type PurchaseRow = Prisma.PurchaseGetPayload<{ include: typeof purchaseInclude }> & Partial<Pick<Prisma.PurchaseGetPayload<{ include: typeof detailInclude }>, "items">>;

function toPurchase(row: PurchaseRow): Purchase {
  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    subtotal: row.subtotal.toNumber(),
    tax: row.tax.toNumber(),
    total: row.total.toNumber(),
    note: row.note,
    orderedAt: row.orderedAt?.toISOString() ?? null,
    receivedAt: row.receivedAt?.toISOString() ?? null,
    supplier: row.supplier,
    createdBy: row.createdBy ? { id: row.createdBy.id, name: personName(row.createdBy)! } : null,
    itemCount: row._count.items,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    items: row.items?.map((item) => ({
      id: item.id,
      quantity: item.quantity.toNumber(),
      unitCost: item.unitCost.toNumber(),
      total: item.total.toNumber(),
      product: { id: item.product.id, name: item.product.name, sku: item.product.sku, unit: item.product.unit.shortName },
    })),
  };
}

const purchaseSchema = z.object({
  supplierId: z.string().min(1, "Supplier is required"),
  tax: money("Tax").default(0),
  note: optionalText(500),
  items: z
    .array(z.object({ productId: z.string().min(1), quantity: quantity(), unitCost: money("Unit cost") }))
    .min(1, "Add at least one item")
    .max(200)
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, "Each product can only appear once"),
});
type PurchaseBody = z.infer<typeof purchaseSchema>;

const listSchema = paginationQuerySchema.extend({
  search: searchText,
  status: z.enum(["DRAFT", "ORDERED", "RECEIVED", "CANCELLED"]).optional(),
  supplierId: z.string().optional(),
});

async function buildLines(tx: Tx, body: PurchaseBody) {
  const supplier = await tx.supplier.findUnique({ where: { id: body.supplierId } });
  if (!supplier) throw HttpError.badRequest("Supplier not found", "SUPPLIER_NOT_FOUND");

  const products = await tx.product.findMany({ where: { id: { in: body.items.map((i) => i.productId) } }, include: { unit: true } });
  const byId = new Map(products.map((p) => [p.id, p]));

  const lines = body.items.map((item) => {
    const product = byId.get(item.productId);
    if (!product) throw HttpError.badRequest("One of the products no longer exists", "PRODUCT_NOT_FOUND");
    if (!product.unit.allowsDecimal && !Number.isInteger(item.quantity)) {
      throw HttpError.badRequest(`"${product.name}" is ordered in whole units`, "WHOLE_UNITS_ONLY");
    }
    const qty = new Prisma.Decimal(item.quantity);
    const unitCost = new Prisma.Decimal(item.unitCost);
    return { productId: item.productId, quantity: qty, unitCost, total: roundMoney(qty.mul(unitCost)) };
  });

  const subtotal = lines.reduce((sum, line) => sum.add(line.total), new Prisma.Decimal(0));
  const tax = new Prisma.Decimal(body.tax);
  return { lines, subtotal, tax, total: subtotal.add(tax) };
}

async function loadForUpdate(tx: Tx, id: string, allowed: PurchaseStatus[]) {
  const purchase = await tx.purchase.findUnique({ where: { id }, include: { items: true } });
  if (!purchase) throw HttpError.notFound("Purchase not found");
  if (!allowed.includes(purchase.status)) {
    throw HttpError.conflict(`This purchase is ${purchase.status.toLowerCase()} and can no longer be changed this way`, "INVALID_STATUS");
  }
  return purchase;
}

const detail = (tx: Tx | typeof prisma, id: string) => tx.purchase.findUniqueOrThrow({ where: { id }, include: detailInclude });

purchasesRouter.get(
  "/",
  requirePermission(PERMISSIONS.PURCHASES_READ),
  validate({ query: listSchema }),
  asyncHandler(async (request, response) => {
    const query = queryOf<z.infer<typeof listSchema>>(request);
    const where: Prisma.PurchaseWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
      ...(query.search
        ? { OR: [{ reference: { contains: query.search, mode: "insensitive" } }, { supplier: { name: { contains: query.search, mode: "insensitive" } } }] }
        : {}),
    };
    const [rows, total] = await prisma.$transaction([
      prisma.purchase.findMany({ where, include: purchaseInclude, orderBy: { createdAt: "desc" }, ...toSkipTake(query) }),
      prisma.purchase.count({ where }),
    ]);
    response.json({ data: rows.map(toPurchase), meta: buildPaginationMeta(query, total) });
  }),
);

purchasesRouter.get(
  "/:id",
  requirePermission(PERMISSIONS.PURCHASES_READ),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const row = await prisma.purchase.findUnique({ where: { id: request.params.id }, include: detailInclude });
    if (!row) throw HttpError.notFound("Purchase not found");
    response.json({ data: toPurchase(row) });
  }),
);

purchasesRouter.post(
  "/",
  requirePermission(PERMISSIONS.PURCHASES_WRITE),
  validate({ body: purchaseSchema }),
  asyncHandler(async (request, response) => {
    const body = request.body as PurchaseBody;
    const row = await prisma.$transaction(async (tx) => {
      const { lines, subtotal, tax, total } = await buildLines(tx, body);
      const created = await tx.purchase.create({
        data: {
          reference: await nextReference(tx, "PO"),
          supplierId: body.supplierId,
          note: body.note,
          subtotal,
          tax,
          total,
          createdById: currentUser(request).id,
          items: { create: lines },
        },
      });
      return detail(tx, created.id);
    });
    response.status(201).json({ data: toPurchase(row) });
  }),
);

purchasesRouter.put(
  "/:id",
  requirePermission(PERMISSIONS.PURCHASES_WRITE),
  validate({ params: idParams, body: purchaseSchema }),
  asyncHandler(async (request, response) => {
    const body = request.body as PurchaseBody;
    const row = await prisma.$transaction(async (tx) => {
      await loadForUpdate(tx, request.params.id, ["DRAFT", "ORDERED"]);
      const { lines, subtotal, tax, total } = await buildLines(tx, body);
      await tx.purchaseItem.deleteMany({ where: { purchaseId: request.params.id } });
      await tx.purchase.update({
        where: { id: request.params.id },
        data: { supplierId: body.supplierId, note: body.note, subtotal, tax, total, items: { create: lines } },
      });
      return detail(tx, request.params.id);
    });
    response.json({ data: toPurchase(row) });
  }),
);

purchasesRouter.post(
  "/:id/order",
  requirePermission(PERMISSIONS.PURCHASES_WRITE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const row = await prisma.$transaction(async (tx) => {
      await loadForUpdate(tx, request.params.id, ["DRAFT"]);
      await tx.purchase.update({ where: { id: request.params.id }, data: { status: "ORDERED", orderedAt: new Date() } });
      return detail(tx, request.params.id);
    });
    response.json({ data: toPurchase(row) });
  }),
);

const receiveSchema = z.object({ updateCostPrices: z.boolean().default(true) });

/** Receiving adds every line to stock, optionally refreshes product cost prices, and books the expense. */
purchasesRouter.post(
  "/:id/receive",
  requirePermission(PERMISSIONS.PURCHASES_WRITE),
  validate({ params: idParams, body: receiveSchema }),
  asyncHandler(async (request, response) => {
    const { updateCostPrices } = request.body as z.infer<typeof receiveSchema>;
    const userId = currentUser(request).id;
    const row = await prisma.$transaction(async (tx) => {
      const purchase = await loadForUpdate(tx, request.params.id, ["DRAFT", "ORDERED"]);
      for (const item of purchase.items) {
        await applyStockChange(tx, {
          productId: item.productId,
          quantity: item.quantity,
          type: "PURCHASE",
          referenceType: "Purchase",
          referenceId: purchase.id,
          note: purchase.reference,
          userId,
        });
        if (updateCostPrices) await tx.product.update({ where: { id: item.productId }, data: { costPrice: item.unitCost } });
      }
      const now = new Date();
      await tx.purchase.update({ where: { id: purchase.id }, data: { status: "RECEIVED", receivedAt: now, orderedAt: purchase.orderedAt ?? now } });
      await tx.financeTransaction.create({
        data: { type: "EXPENSE", description: `Purchase ${purchase.reference}`, amount: purchase.total, sourceType: "Purchase", sourceId: purchase.id, occurredAt: now },
      });
      return detail(tx, purchase.id);
    });
    response.json({ data: toPurchase(row) });
  }),
);

purchasesRouter.post(
  "/:id/cancel",
  requirePermission(PERMISSIONS.PURCHASES_WRITE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const row = await prisma.$transaction(async (tx) => {
      await loadForUpdate(tx, request.params.id, ["DRAFT", "ORDERED"]);
      await tx.purchase.update({ where: { id: request.params.id }, data: { status: "CANCELLED" } });
      return detail(tx, request.params.id);
    });
    response.json({ data: toPurchase(row) });
  }),
);

purchasesRouter.delete(
  "/:id",
  requirePermission(PERMISSIONS.PURCHASES_WRITE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    await prisma.$transaction(async (tx) => {
      await loadForUpdate(tx, request.params.id, ["DRAFT"]);
      await tx.purchase.delete({ where: { id: request.params.id } });
    });
    response.status(204).end();
  }),
);
