import { prisma } from "../../config/database.js";
import { audit, D, nextDocumentNo, num, runInTransaction, storeContext } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { addStock, expiredBatches, removeStock } from "../../lib/stock.js";
import { addDays, dateOnly, resolveRange, todayIn } from "../../lib/time.js";
import { adjustmentInclude, batchInclude, movementInclude, toAdjustment, toBatch, toMovement } from "./inventory.mapper.js";
// ─── Batches ─────────────────────────────────────────────────────────────────
/** Batches expiring within the warning window (or already expired), with stock remaining. */
export async function batchesByExpiry(view, take) {
    const { timezone, settings, warehouseId } = await storeContext();
    const today = todayIn(timezone);
    const expiryDate = view === "expired" ? { lt: new Date(today) } : { gte: new Date(today), lte: new Date(addDays(today, settings.expiryWarningDays)) };
    const rows = await prisma.stockBatch.findMany({
        where: { warehouseId, quantityRemainingBase: { gt: 0 }, batchStatus: { in: ["ACTIVE", "EXPIRED"] }, expiryDate },
        include: batchInclude,
        orderBy: [{ expiryDate: "asc" }, { id: "asc" }],
        take,
    });
    return rows.map((row) => toBatch(row, today));
}
export async function listBatches(query) {
    const { timezone, settings, warehouseId } = await storeContext();
    const today = todayIn(timezone);
    const where = {
        warehouseId,
        productId: query.productId ?? undefined,
        product: query.search ? { OR: [{ productName: { contains: query.search } }, { sku: { contains: query.search } }] } : undefined,
        ...(query.view === "in_stock" ? { quantityRemainingBase: { gt: 0 } } : {}),
        ...(query.view === "expiring" ? { quantityRemainingBase: { gt: 0 }, expiryDate: { gte: new Date(today), lte: new Date(addDays(today, settings.expiryWarningDays)) } } : {}),
        ...(query.view === "expired" ? { quantityRemainingBase: { gt: 0 }, expiryDate: { lt: new Date(today) } } : {}),
        ...(query.view === "quarantined" ? { batchStatus: "QUARANTINED", quantityRemainingBase: { gt: 0 } } : {}),
    };
    const [rows, total] = await Promise.all([
        prisma.stockBatch.findMany({ where, include: batchInclude, orderBy: [{ expiryDate: { sort: "asc", nulls: "last" } }, { receivedAt: "asc" }], ...toSkipTake(query) }),
        prisma.stockBatch.count({ where }),
    ]);
    return { data: rows.map((row) => toBatch(row, today)), meta: buildPaginationMeta(query, total) };
}
/** Corrects a batch's number or expiry, or quarantines/releases it. */
export async function updateBatch(batchId, input, actor) {
    const { timezone } = await storeContext();
    const today = todayIn(timezone);
    const row = await runInTransaction(async (tx) => {
        await tx.$queryRaw `SELECT id FROM stock_batches WHERE id = ${batchId} FOR UPDATE`;
        const batch = await tx.stockBatch.findUnique({ where: { id: batchId } });
        if (!batch)
            throw HttpError.notFound("Batch not found");
        if (input.status && batch.batchStatus === "DEPLETED")
            throw HttpError.conflict("This batch has no stock left", "INVALID_STATUS");
        const expiry = input.expiryDate === undefined ? batch.expiryDate : input.expiryDate ? new Date(input.expiryDate) : null;
        // Releasing (or keeping) an unquarantined batch: its status follows its expiry date.
        const wantsQuarantine = input.status ? input.status === "QUARANTINED" : batch.batchStatus === "QUARANTINED";
        const status = batch.batchStatus === "DEPLETED" ? "DEPLETED" : wantsQuarantine ? "QUARANTINED" : expiry && dateOnly(expiry) < today ? "EXPIRED" : "ACTIVE";
        const updated = await tx.stockBatch.update({
            where: { id: batchId },
            data: { batchStatus: status, batchNo: input.batchNo === undefined ? undefined : input.batchNo, expiryDate: expiry },
            include: batchInclude,
        });
        await audit(tx, {
            userId: actor.userId,
            action: status === "QUARANTINED" && batch.batchStatus !== "QUARANTINED" ? "QUARANTINE" : batch.batchStatus === "QUARANTINED" && status !== "QUARANTINED" ? "RELEASE" : "UPDATE",
            entityType: "stock_batch",
            entityId: batchId,
            oldValues: { status: batch.batchStatus, batchNo: batch.batchNo, expiryDate: dateOnly(batch.expiryDate) },
            newValues: { status, batchNo: updated.batchNo, expiryDate: dateOnly(updated.expiryDate), reason: input.reason },
            ipAddress: actor.ip,
        });
        return updated;
    });
    return toBatch(row, today);
}
// ─── Movements ───────────────────────────────────────────────────────────────
export async function listMovements(query) {
    const { timezone } = await storeContext();
    const range = query.from || query.to ? resolveRange(query, timezone) : null;
    const where = {
        productId: query.productId ?? undefined,
        movementType: query.type,
        movementAt: range ? { gte: range.start, lt: range.endExclusive } : undefined,
        product: query.search ? { OR: [{ productName: { contains: query.search } }, { sku: { contains: query.search } }] } : undefined,
    };
    const [rows, total] = await Promise.all([
        prisma.inventoryMovement.findMany({ where, include: movementInclude, orderBy: [{ movementAt: "desc" }, { id: "desc" }], ...toSkipTake(query) }),
        prisma.inventoryMovement.count({ where }),
    ]);
    return { data: rows.map(toMovement), meta: buildPaginationMeta(query, total) };
}
// ─── Adjustments ─────────────────────────────────────────────────────────────
export async function listAdjustments(query) {
    const where = { reason: query.reason, status: "POSTED" };
    const [rows, total] = await Promise.all([
        prisma.stockAdjustment.findMany({ where, include: adjustmentInclude, orderBy: { id: "desc" }, ...toSkipTake(query) }),
        prisma.stockAdjustment.count({ where }),
    ]);
    return { data: rows.map((row) => toAdjustment(row)), meta: buildPaginationMeta(query, total) };
}
export async function getAdjustment(adjustmentId) {
    const row = await prisma.stockAdjustment.findUnique({ where: { id: adjustmentId }, include: adjustmentInclude });
    if (!row)
        throw HttpError.notFound("Adjustment not found");
    return toAdjustment(row, true);
}
/** Outgoing movement type by reason: damaged and expired stock is written off as such. */
function outMovementFor(reason) {
    if (reason === "DAMAGED")
        return "DAMAGE_OUT";
    if (reason === "EXPIRED")
        return "EXPIRED_OUT";
    return "ADJUSTMENT_OUT";
}
export async function postAdjustment(tx, input, userId) {
    const { warehouseId, timezone } = await storeContext(tx);
    if (input.items.some((item) => item.quantity > 0) && (input.reason === "DAMAGED" || input.reason === "EXPIRED")) {
        throw HttpError.badRequest("Damaged and expired write-offs can only remove stock", "INVALID_ADJUSTMENT");
    }
    const adjustment = await tx.stockAdjustment.create({
        data: { adjustmentNo: await nextDocumentNo(tx, "ADJ", timezone), warehouseId, adjustmentDate: new Date(), reason: input.reason, status: "POSTED", notes: input.notes ?? null, createdBy: userId, approvedBy: userId },
    });
    for (const item of input.items) {
        const product = await tx.product.findUnique({ where: { id: item.productId }, include: { stocks: { where: { warehouseId } } } });
        if (!product)
            throw HttpError.badRequest("Product not found", "PRODUCT_NOT_FOUND");
        const reference = { referenceType: "ADJUSTMENT", referenceId: adjustment.id, userId, notes: item.notes ?? input.notes ?? null };
        if (item.quantity > 0) {
            if (product.trackExpiry && !item.expiryDate)
                throw HttpError.badRequest(`Enter an expiry date for "${product.productName}"`, "EXPIRY_REQUIRED");
            const unitCost = D(item.unitCostKhr ?? num(product.stocks[0]?.averageCostKhr));
            const { batchId } = await addStock(tx, {
                warehouseId,
                productId: product.id,
                quantity: D(item.quantity),
                unitCostKhr: unitCost,
                type: "ADJUSTMENT_IN",
                batch: { expiryDate: item.expiryDate ? new Date(item.expiryDate) : null, batchNo: null },
                ...reference,
            });
            await tx.stockAdjustmentItem.create({ data: { adjustmentId: adjustment.id, productId: product.id, batchId, quantityDeltaBase: D(item.quantity), unitCostKhr: unitCost, notes: item.notes ?? null } });
        }
        else {
            const { allocations } = await removeStock(tx, {
                warehouseId,
                productId: product.id,
                quantity: D(-item.quantity),
                type: outMovementFor(input.reason),
                batchId: item.batchId ?? null,
                excludeExpired: false,
                ...reference,
            });
            for (const allocation of allocations) {
                await tx.stockAdjustmentItem.create({
                    data: { adjustmentId: adjustment.id, productId: product.id, batchId: allocation.batchId, quantityDeltaBase: allocation.quantity.negated(), unitCostKhr: allocation.unitCostKhr, notes: item.notes ?? null },
                });
            }
        }
    }
    await audit(tx, { userId, action: "POST", entityType: "stock_adjustment", entityId: adjustment.id, newValues: input });
    return adjustment.id;
}
export async function createAdjustment(input, actor) {
    const adjustmentId = await runInTransaction((tx) => postAdjustment(tx, input, actor.userId));
    return getAdjustment(adjustmentId);
}
/** Writes off every expired batch that still holds stock, as one EXPIRED adjustment. */
export async function writeOffExpired(actor) {
    const adjustmentId = await runInTransaction(async (tx) => {
        const { warehouseId } = await storeContext(tx);
        const batches = await expiredBatches(tx, warehouseId);
        if (batches.length === 0)
            throw HttpError.badRequest("There are no expired batches with stock", "NOTHING_TO_WRITE_OFF");
        const adjustment = await postAdjustment(tx, { reason: "EXPIRED", notes: "Expired stock write-off", items: batches.map((batch) => ({ productId: batch.productId, quantity: -num(batch.quantityRemainingBase), batchId: batch.id })) }, actor.userId);
        await tx.stockBatch.updateMany({ where: { id: { in: batches.map((b) => b.id) } }, data: { batchStatus: "EXPIRED" } });
        return adjustment;
    });
    return getAdjustment(adjustmentId);
}
//# sourceMappingURL=inventory.service.js.map