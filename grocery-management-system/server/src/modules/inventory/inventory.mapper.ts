import type { InventoryMovement, StockAdjustment, StockBatch } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { num, ZERO } from "../../lib/db.js";
import { dateOnly, daysBetween } from "../../lib/time.js";

const productRef = { select: { id: true, productName: true, sku: true, baseUnit: { select: { unitSymbol: true } } } } satisfies Prisma.ProductDefaultArgs;
type ProductRef = Prisma.ProductGetPayload<typeof productRef>;
const toProductRef = (product: ProductRef) => ({ id: product.id.toString(), name: product.productName, sku: product.sku, unitSymbol: product.baseUnit.unitSymbol });

export const batchInclude = { product: productRef } satisfies Prisma.StockBatchInclude;

export function toBatch(row: Prisma.StockBatchGetPayload<{ include: typeof batchInclude }>, today: string): StockBatch {
  const expiry = dateOnly(row.expiryDate);
  return {
    id: row.id.toString(),
    product: toProductRef(row.product),
    batchNo: row.batchNo,
    expiryDate: expiry,
    daysToExpiry: expiry ? daysBetween(today, expiry) : null,
    receivedAt: row.receivedAt.toISOString(),
    quantityReceived: num(row.quantityReceivedBase),
    quantityRemaining: num(row.quantityRemainingBase),
    unitCostKhr: num(row.unitCostKhr),
    status: row.batchStatus,
  };
}

export const movementInclude = { product: productRef, batch: { select: { batchNo: true } }, creator: { select: { fullName: true } } } satisfies Prisma.InventoryMovementInclude;

export const toMovement = (row: Prisma.InventoryMovementGetPayload<{ include: typeof movementInclude }>): InventoryMovement => ({
  id: row.id.toString(),
  product: toProductRef(row.product),
  type: row.movementType,
  quantity: num(row.quantityDeltaBase),
  balanceAfter: num(row.balanceAfterBase),
  unitCostKhr: num(row.unitCostKhr),
  batchNo: row.batch?.batchNo ?? null,
  referenceType: row.referenceType,
  referenceId: row.referenceId?.toString() ?? null,
  notes: row.notes,
  movementAt: row.movementAt.toISOString(),
  createdBy: row.creator.fullName,
});

export const adjustmentInclude = {
  creator: { select: { fullName: true } },
  items: { include: { product: productRef, batch: { select: { batchNo: true } } } },
} satisfies Prisma.StockAdjustmentInclude;

export function toAdjustment(row: Prisma.StockAdjustmentGetPayload<{ include: typeof adjustmentInclude }>, withItems = false): StockAdjustment {
  return {
    id: row.id.toString(),
    adjustmentNo: row.adjustmentNo,
    reason: row.reason,
    adjustmentDate: row.adjustmentDate.toISOString(),
    notes: row.notes,
    createdBy: row.creator.fullName,
    itemCount: row.items.length,
    valueKhr: num(row.items.reduce((sum, item) => sum.add(item.quantityDeltaBase.mul(item.unitCostKhr)), ZERO)),
    items: withItems
      ? row.items.map((item) => ({
          id: item.id.toString(),
          product: toProductRef(item.product),
          batchNo: item.batch?.batchNo ?? null,
          quantityDelta: num(item.quantityDeltaBase),
          unitCostKhr: num(item.unitCostKhr),
          notes: item.notes,
        }))
      : undefined,
  };
}
