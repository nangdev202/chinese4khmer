import { num, ZERO } from "../../lib/db.js";
import { dateOnly, daysBetween } from "../../lib/time.js";
const productRef = { select: { id: true, productName: true, sku: true, baseUnit: { select: { unitSymbol: true } } } };
const toProductRef = (product) => ({ id: product.id.toString(), name: product.productName, sku: product.sku, unitSymbol: product.baseUnit.unitSymbol });
export const batchInclude = { product: productRef };
export function toBatch(row, today) {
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
export const movementInclude = { product: productRef, batch: { select: { batchNo: true } }, creator: { select: { fullName: true } } };
export const toMovement = (row) => ({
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
};
export function toAdjustment(row, withItems = false) {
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
//# sourceMappingURL=inventory.mapper.js.map