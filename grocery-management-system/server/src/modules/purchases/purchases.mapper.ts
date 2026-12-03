import type { CurrencyCode, Payment, PurchaseOrder } from "@grocery/shared";
import { Prisma } from "@prisma/client";
import { num, round2, ZERO } from "../../lib/db.js";
import { dateOnly } from "../../lib/time.js";

export type PurchaseValues = { receivedKhr: Prisma.Decimal; returnedKhr: Prisma.Decimal };

export const listInclude = {
  supplier: { select: { id: true, supplierName: true } },
  warehouse: { select: { id: true, warehouseName: true } },
  creator: { select: { fullName: true } },
  _count: { select: { items: true } },
} satisfies Prisma.PurchaseOrderInclude;

export const detailInclude = {
  ...listInclude,
  items: { include: { product: { select: { id: true, productName: true, sku: true, trackExpiry: true } }, productUnit: { include: { unit: true } } }, orderBy: { id: "asc" } },
  receipts: {
    where: { status: "POSTED" },
    include: {
      receiver: { select: { fullName: true } },
      items: { include: { product: { select: { productName: true } }, productUnit: { include: { unit: true } }, batches: { select: { quantityRemainingBase: true } }, returnItems: { select: { quantityBase: true } } } },
    },
    orderBy: { id: "asc" },
  },
  payments: { include: { paymentMethod: true, cashAccount: true, payer: { select: { fullName: true } } }, orderBy: { id: "asc" } },
  returns: { where: { status: "POSTED" }, include: { creator: { select: { fullName: true } } }, orderBy: { id: "asc" } },
} satisfies Prisma.PurchaseOrderInclude;

export type ListRow = Prisma.PurchaseOrderGetPayload<{ include: typeof listInclude }>;
export type DetailRow = Prisma.PurchaseOrderGetPayload<{ include: typeof detailInclude }>;

export function toPurchase(row: ListRow | DetailRow, values: PurchaseValues): PurchaseOrder {
  const receivedKhr = row.status === "RECEIVED" ? row.totalKhr : round2(values.receivedKhr);
  const balance = receivedKhr.sub(values.returnedKhr).sub(row.paidAmountKhr);
  const detail = "items" in row ? (row as DetailRow) : null;
  return {
    id: row.id.toString(),
    purchaseNo: row.purchaseNo,
    supplier: { id: row.supplier.id.toString(), name: row.supplier.supplierName },
    warehouse: { id: row.warehouse.id.toString(), name: row.warehouse.warehouseName },
    orderDate: row.orderDate.toISOString(),
    expectedAt: row.expectedAt?.toISOString() ?? null,
    currencyCode: row.currencyCode as CurrencyCode,
    exchangeRate: num(row.exchangeRateToKhr),
    subtotal: num(row.subtotal),
    discount: num(row.discountAmount),
    tax: num(row.taxAmount),
    total: num(row.totalAmount),
    totalKhr: num(row.totalKhr),
    receivedKhr: num(receivedKhr),
    returnedKhr: num(values.returnedKhr),
    paidKhr: num(row.paidAmountKhr),
    balanceKhr: num(balance),
    paymentStatus: row.paymentStatus,
    status: row.status,
    notes: row.notes,
    createdBy: row.creator.fullName,
    itemCount: row._count.items,
    createdAt: row.createdAt.toISOString(),
    items: detail?.items.map((item) => ({
      id: item.id.toString(),
      product: { id: item.product.id.toString(), name: item.product.productName, sku: item.product.sku, trackExpiry: item.product.trackExpiry },
      productUnitId: item.productUnitId.toString(),
      unitSymbol: item.productUnit.unit.unitSymbol,
      conversionToBase: num(item.conversionToBaseSnapshot),
      quantity: num(item.quantity),
      quantityReceived: num(item.quantityReceivedBase.div(item.conversionToBaseSnapshot)),
      unitCost: num(item.unitCost),
      lineTotal: num(item.lineTotal),
    })),
    receipts: detail?.receipts.map((receipt) => ({
      id: receipt.id.toString(),
      receiptNo: receipt.receiptNo,
      receivedAt: receipt.receivedAt.toISOString(),
      receivedBy: receipt.receiver.fullName,
      notes: receipt.notes,
      items: receipt.items.map((item) => {
        const returned = item.returnItems.reduce((sum, r) => sum.add(r.quantityBase), ZERO);
        const inBatch = item.batches.reduce((sum, b) => sum.add(b.quantityRemainingBase), ZERO);
        const returnable = Prisma.Decimal.min(item.quantityBase.sub(returned), inBatch);
        return {
          id: item.id.toString(),
          productName: item.product.productName,
          quantity: num(item.quantityReceived),
          unitSymbol: item.productUnit.unit.unitSymbol,
          batchNo: item.batchNo,
          expiryDate: dateOnly(item.expiryDate),
          unitCostKhr: num(item.unitCostKhr),
          returnableBase: num(returnable),
        };
      }),
    })),
    payments: detail?.payments.map(
      (p): Payment => ({
        id: p.id.toString(),
        method: p.paymentMethod.methodName,
        account: p.cashAccount.accountName,
        amount: num(p.amount),
        currencyCode: p.currencyCode as CurrencyCode,
        exchangeRate: num(p.exchangeRateToKhr),
        amountKhr: num(p.amountKhr),
        referenceNo: p.referenceNo,
        paidAt: p.paidAt.toISOString(),
        by: p.payer.fullName,
      }),
    ),
    returns: detail?.returns.map((r) => ({ id: r.id.toString(), returnNo: r.returnNo, returnedAt: r.returnedAt.toISOString(), reason: r.reason, totalAmount: num(r.totalAmount), totalKhr: num(r.totalKhr), createdBy: r.creator.fullName })),
  };
}

