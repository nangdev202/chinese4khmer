import { PAYMENT_METHODS, PERMISSIONS, type Sale } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { applyStockChange, nextReference, personName, roundMoney } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, paginationQuerySchema, toSkipTake } from "../../lib/pagination.js";
import { addDays, idParams, money, optionalText, quantity, searchText } from "../../lib/validators.js";
import { currentUser, requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";

export const salesRouter = Router();

export const saleInclude = {
  customer: { select: { id: true, firstName: true, lastName: true } },
  cashier: { select: { id: true, firstName: true, lastName: true } },
  _count: { select: { items: true } },
} satisfies Prisma.SaleInclude;

const detailInclude = {
  ...saleInclude,
  items: { include: { product: { select: { id: true, sku: true, unit: { select: { shortName: true } } } } }, orderBy: { id: "asc" } },
} satisfies Prisma.SaleInclude;

type SaleRow = Prisma.SaleGetPayload<{ include: typeof saleInclude }> & Partial<Pick<Prisma.SaleGetPayload<{ include: typeof detailInclude }>, "items">>;

export function toSale(row: SaleRow): Sale {
  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    paymentMethod: row.paymentMethod,
    subtotal: row.subtotal.toNumber(),
    discount: row.discount.toNumber(),
    tax: row.tax.toNumber(),
    total: row.total.toNumber(),
    amountPaid: row.amountPaid.toNumber(),
    changeDue: row.changeDue.toNumber(),
    note: row.note,
    soldAt: row.soldAt.toISOString(),
    refundedAt: row.refundedAt?.toISOString() ?? null,
    refundReason: row.refundReason,
    customer: row.customer ? { id: row.customer.id, name: personName(row.customer)! } : null,
    cashier: row.cashier ? { id: row.cashier.id, name: personName(row.cashier)! } : null,
    itemCount: row._count.items,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    items: row.items?.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity.toNumber(),
      unitPrice: item.unitPrice.toNumber(),
      discount: item.discount.toNumber(),
      tax: item.tax.toNumber(),
      total: item.total.toNumber(),
      product: { id: item.product.id, sku: item.product.sku, unit: item.product.unit.shortName },
    })),
  };
}

const saleSchema = z.object({
  customerId: z.string().min(1).nullable().optional(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  discount: money("Discount").default(0),
  amountPaid: money("Amount paid"),
  note: optionalText(300),
  items: z
    .array(z.object({ productId: z.string().min(1), quantity: quantity(), discount: money("Line discount").default(0) }))
    .min(1, "The cart is empty")
    .max(300),
});
type SaleBody = z.infer<typeof saleSchema>;

const listSchema = paginationQuerySchema.extend({
  search: searchText,
  status: z.enum(["COMPLETED", "REFUNDED", "VOIDED"]).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  customerId: z.string().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

const D = (value: Prisma.Decimal.Value) => new Prisma.Decimal(value);

/**
 * Prices come from the database, never the client. Order discount is spread across lines in
 * proportion to their value so each line's tax is computed on what the customer actually paid.
 */
async function priceSale(body: SaleBody) {
  // Merge duplicate lines for the same product (e.g. scanned twice).
  const merged = new Map<string, { quantity: Prisma.Decimal; discount: Prisma.Decimal }>();
  for (const item of body.items) {
    const existing = merged.get(item.productId);
    merged.set(item.productId, {
      quantity: (existing?.quantity ?? D(0)).add(item.quantity),
      discount: (existing?.discount ?? D(0)).add(item.discount),
    });
  }

  const products = await prisma.product.findMany({ where: { id: { in: [...merged.keys()] } }, include: { unit: true } });
  const byId = new Map(products.map((p) => [p.id, p]));

  const lines = [...merged.entries()].map(([productId, item]) => {
    const product = byId.get(productId);
    if (!product) throw HttpError.badRequest("A product in the cart no longer exists", "PRODUCT_NOT_FOUND");
    if (!product.isActive) throw HttpError.badRequest(`"${product.name}" is no longer for sale`, "PRODUCT_INACTIVE");
    if (!product.unit.allowsDecimal && !item.quantity.isInteger()) {
      throw HttpError.badRequest(`"${product.name}" is sold in whole units`, "WHOLE_UNITS_ONLY");
    }
    const gross = roundMoney(item.quantity.mul(product.salePrice));
    if (item.discount.gt(gross)) throw HttpError.badRequest(`Discount on "${product.name}" is larger than the line total`, "INVALID_DISCOUNT");
    return { product, quantity: item.quantity, gross, lineDiscount: item.discount };
  });

  const subtotal = lines.reduce((sum, l) => sum.add(l.gross), D(0));
  const netBeforeOrderDiscount = lines.reduce((sum, l) => sum.add(l.gross.sub(l.lineDiscount)), D(0));
  const orderDiscount = D(body.discount);
  if (orderDiscount.gt(netBeforeOrderDiscount)) throw HttpError.badRequest("Discount is larger than the order total", "INVALID_DISCOUNT");

  let remainingOrderDiscount = orderDiscount;
  const priced = lines.map((line, index) => {
    const net = line.gross.sub(line.lineDiscount);
    const share =
      index === lines.length - 1
        ? remainingOrderDiscount // last line absorbs rounding so shares sum exactly
        : netBeforeOrderDiscount.isZero()
          ? D(0)
          : roundMoney(orderDiscount.mul(net).div(netBeforeOrderDiscount));
    remainingOrderDiscount = remainingOrderDiscount.sub(share);
    const discount = line.lineDiscount.add(share);
    const taxable = line.gross.sub(discount);
    const tax = roundMoney(taxable.mul(line.product.taxRate));
    return {
      productId: line.product.id,
      name: line.product.name,
      quantity: line.quantity,
      unitPrice: line.product.salePrice,
      unitCost: line.product.costPrice,
      discount,
      tax,
      total: taxable.add(tax),
    };
  });

  const discount = priced.reduce((sum, l) => sum.add(l.discount), D(0));
  const tax = priced.reduce((sum, l) => sum.add(l.tax), D(0));
  const total = subtotal.sub(discount).add(tax);
  return { priced, subtotal, discount, tax, total };
}

salesRouter.get(
  "/",
  requirePermission(PERMISSIONS.SALES_READ),
  validate({ query: listSchema }),
  asyncHandler(async (request, response) => {
    const query = queryOf<z.infer<typeof listSchema>>(request);
    const where: Prisma.SaleWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.from || query.to
        ? {
            soldAt: {
              ...(query.from ? { gte: new Date(`${query.from}T00:00:00`) } : {}),
              ...(query.to ? { lt: addDays(new Date(`${query.to}T00:00:00`), 1) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { reference: { contains: query.search, mode: "insensitive" } },
              { customer: { OR: [{ firstName: { contains: query.search, mode: "insensitive" } }, { lastName: { contains: query.search, mode: "insensitive" } }] } },
            ],
          }
        : {}),
    };
    const [rows, total] = await prisma.$transaction([
      prisma.sale.findMany({ where, include: saleInclude, orderBy: { soldAt: "desc" }, ...toSkipTake(query) }),
      prisma.sale.count({ where }),
    ]);
    response.json({ data: rows.map(toSale), meta: buildPaginationMeta(query, total) });
  }),
);

salesRouter.get(
  "/:id",
  requirePermission(PERMISSIONS.SALES_READ, PERMISSIONS.SALES_CREATE),
  validate({ params: idParams }),
  asyncHandler(async (request, response) => {
    const row = await prisma.sale.findUnique({ where: { id: request.params.id }, include: detailInclude });
    if (!row) throw HttpError.notFound("Sale not found");
    response.json({ data: toSale(row) });
  }),
);

/** Checkout: prices the cart, removes stock (failing if any line is short), and books income. */
salesRouter.post(
  "/",
  requirePermission(PERMISSIONS.SALES_CREATE),
  validate({ body: saleSchema }),
  asyncHandler(async (request, response) => {
    const body = request.body as SaleBody;
    const userId = currentUser(request).id;

    if (body.customerId && !(await prisma.customer.findUnique({ where: { id: body.customerId }, select: { id: true } }))) {
      throw HttpError.badRequest("Customer not found", "CUSTOMER_NOT_FOUND");
    }

    const { priced, subtotal, discount, tax, total } = await priceSale(body);
    const amountPaid = D(body.amountPaid);
    if (amountPaid.lt(total)) {
      throw HttpError.badRequest(`Amount paid (${amountPaid.toFixed(2)}) is less than the total (${total.toFixed(2)})`, "INSUFFICIENT_PAYMENT");
    }

    const row = await prisma.$transaction(async (tx) => {
      const reference = await nextReference(tx, "SAL");
      const sale = await tx.sale.create({
        data: {
          reference,
          customerId: body.customerId ?? null,
          cashierId: userId,
          paymentMethod: body.paymentMethod,
          subtotal,
          discount,
          tax,
          total,
          amountPaid,
          changeDue: amountPaid.sub(total),
          note: body.note,
          items: { create: priced },
        },
      });
      for (const line of priced) {
        await applyStockChange(tx, {
          productId: line.productId,
          quantity: line.quantity.negated(),
          type: "SALE",
          referenceType: "Sale",
          referenceId: sale.id,
          note: reference,
          userId,
          preventNegative: true,
        });
      }
      await tx.financeTransaction.create({
        data: { type: "INCOME", description: `Sale ${reference}`, amount: total, sourceType: "Sale", sourceId: sale.id, occurredAt: sale.soldAt },
      });
      return tx.sale.findUniqueOrThrow({ where: { id: sale.id }, include: detailInclude });
    });

    response.status(201).json({ data: toSale(row) });
  }),
);

const refundSchema = z.object({ reason: z.string().trim().min(1, "Give a reason for the refund").max(300) });

/** Full refund: returns every line to stock and books the money going back out. */
salesRouter.post(
  "/:id/refund",
  requirePermission(PERMISSIONS.SALES_REFUND),
  validate({ params: idParams, body: refundSchema }),
  asyncHandler(async (request, response) => {
    const { reason } = request.body as z.infer<typeof refundSchema>;
    const userId = currentUser(request).id;
    const row = await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({ where: { id: request.params.id }, include: { items: true } });
      if (!sale) throw HttpError.notFound("Sale not found");
      if (sale.status !== "COMPLETED") throw HttpError.conflict(`This sale is already ${sale.status.toLowerCase()}`, "INVALID_STATUS");

      // Conditional update guards against two refunds racing each other.
      const updated = await tx.sale.updateMany({
        where: { id: sale.id, status: "COMPLETED" },
        data: { status: "REFUNDED", refundedAt: new Date(), refundReason: reason },
      });
      if (updated.count === 0) throw HttpError.conflict("This sale was just refunded by someone else", "INVALID_STATUS");

      for (const item of sale.items) {
        await applyStockChange(tx, {
          productId: item.productId,
          quantity: item.quantity,
          type: "SALE_RETURN",
          referenceType: "Sale",
          referenceId: sale.id,
          note: `Refund ${sale.reference}: ${reason}`,
          userId,
        });
      }
      await tx.financeTransaction.create({
        data: { type: "EXPENSE", description: `Refund ${sale.reference}`, amount: sale.total, sourceType: "SaleRefund", sourceId: sale.id },
      });
      return tx.sale.findUniqueOrThrow({ where: { id: sale.id }, include: detailInclude });
    });
    response.json({ data: toSale(row) });
  }),
);
