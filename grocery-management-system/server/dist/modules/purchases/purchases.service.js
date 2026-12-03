import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, nextDocumentNo, num, paymentStatusOf, rateToKhr, recordCash, resolvePayment, round2, round4, runInTransaction, storeContext, toKhr, ZERO } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { addStock, removeStock } from "../../lib/stock.js";
import { detailInclude, listInclude, toPurchase } from "./purchases.mapper.js";
// ─── Reads ───────────────────────────────────────────────────────────────────
/** Received (payable) and returned value in KHR per order. A fully received order is payable at its exact total. */
export async function purchaseValues(ids) {
    const values = new Map();
    if (ids.length === 0)
        return values;
    const received = await prisma.$queryRaw `
    SELECT gr.purchase_order_id AS id, SUM(gri.quantity_base * gri.unit_cost_khr) AS v
    FROM goods_receipts gr JOIN goods_receipt_items gri ON gri.goods_receipt_id = gr.id
    WHERE gr.status = 'POSTED' AND gr.purchase_order_id IN (${Prisma.join(ids)}) GROUP BY gr.purchase_order_id`;
    const returned = await prisma.purchaseReturn.groupBy({ by: ["purchaseOrderId"], where: { status: "POSTED", purchaseOrderId: { in: ids } }, _sum: { totalKhr: true } });
    for (const poId of ids) {
        values.set(poId, {
            receivedKhr: D(received.find((r) => r.id === poId)?.v ?? 0),
            returnedKhr: D(returned.find((r) => r.purchaseOrderId === poId)?._sum.totalKhr ?? 0),
        });
    }
    return values;
}
export async function loadPurchase(purchaseId) {
    const row = await prisma.purchaseOrder.findUnique({ where: { id: purchaseId }, include: detailInclude });
    if (!row)
        throw HttpError.notFound("Purchase order not found");
    return toPurchase(row, (await purchaseValues([row.id])).get(row.id));
}
export async function listPurchases(query) {
    const where = {
        status: query.status,
        paymentStatus: query.paymentStatus,
        supplierId: query.supplierId ?? undefined,
        OR: query.search ? [{ purchaseNo: { contains: query.search } }, { supplier: { supplierName: { contains: query.search } } }] : undefined,
    };
    const [rows, total] = await Promise.all([prisma.purchaseOrder.findMany({ where, include: listInclude, orderBy: { id: "desc" }, ...toSkipTake(query) }), prisma.purchaseOrder.count({ where })]);
    const values = await purchaseValues(rows.map((r) => r.id));
    return { data: rows.map((row) => toPurchase(row, values.get(row.id))), meta: buildPaginationMeta(query, total) };
}
// ─── Create / edit ───────────────────────────────────────────────────────────
async function buildPurchase(tx, input) {
    const supplier = await tx.supplier.findUnique({ where: { id: input.supplierId } });
    if (!supplier || !supplier.isActive)
        throw HttpError.badRequest("Choose an active supplier", "SUPPLIER_NOT_FOUND");
    const exchangeRate = input.currencyCode === "KHR" ? D(1) : input.exchangeRate ? D(input.exchangeRate) : await rateToKhr(tx, input.currencyCode);
    const lines = [];
    let subtotal = ZERO;
    for (const item of input.items) {
        const unit = await tx.productUnit.findUnique({ where: { id: item.productUnitId }, include: { product: true, unit: true } });
        if (!unit || !unit.isActive || !unit.product.isActive)
            throw HttpError.badRequest("A product or unit on this order is no longer available", "PRODUCT_NOT_FOUND");
        if (!unit.canPurchase)
            throw HttpError.badRequest(`"${unit.product.productName}" cannot be purchased by the ${unit.unit.unitName}`, "UNIT_NOT_PURCHASABLE");
        if (!unit.unit.allowsDecimal && !Number.isInteger(item.quantity))
            throw HttpError.badRequest(`"${unit.product.productName}" is bought in whole ${unit.unit.unitName.toLowerCase()}s`, "WHOLE_UNITS_ONLY");
        const lineTotal = round4(D(item.quantity).mul(item.unitCost));
        subtotal = subtotal.add(lineTotal);
        lines.push({
            productId: unit.productId,
            productUnitId: unit.id,
            quantity: D(item.quantity),
            conversionToBaseSnapshot: unit.conversionToBase,
            quantityBase: D(item.quantity).mul(unit.conversionToBase),
            unitCost: D(item.unitCost),
            lineTotal,
        });
    }
    const discount = D(input.discount);
    if (discount.gt(subtotal))
        throw HttpError.badRequest("The discount is larger than the order", "INVALID_DISCOUNT");
    const total = subtotal.sub(discount).add(input.tax);
    return {
        header: {
            supplierId: supplier.id,
            orderDate: input.orderDate ? new Date(input.orderDate) : new Date(),
            expectedAt: input.expectedAt ? new Date(input.expectedAt) : null,
            currencyCode: input.currencyCode,
            exchangeRateToKhr: exchangeRate,
            subtotal,
            discountAmount: discount,
            taxAmount: D(input.tax),
            totalAmount: total,
            totalKhr: toKhr(total, exchangeRate),
            notes: input.notes ?? null,
        },
        lines,
    };
}
export async function createPurchase(input, actor) {
    const userId = actor.userId;
    const purchaseId = await runInTransaction(async (tx) => {
        const { warehouseId, timezone } = await storeContext(tx);
        const { header, lines } = await buildPurchase(tx, input);
        const po = await tx.purchaseOrder.create({ data: { ...header, purchaseNo: await nextDocumentNo(tx, "PO", timezone), warehouseId, createdBy: userId, items: { create: lines } } });
        await audit(tx, { userId, action: "CREATE", entityType: "purchase_order", entityId: po.id, newValues: input });
        return po.id;
    });
    return loadPurchase(purchaseId);
}
async function getEditable(tx, purchaseId) {
    const po = await tx.purchaseOrder.findUnique({ where: { id: purchaseId } });
    if (!po)
        throw HttpError.notFound("Purchase order not found");
    if (po.status !== "DRAFT" && po.status !== "ORDERED")
        throw HttpError.conflict(`A ${po.status.toLowerCase().replace("_", " ")} order cannot be changed`, "INVALID_STATUS");
    return po;
}
export async function updatePurchase(purchaseId, input) {
    await runInTransaction(async (tx) => {
        const current = await getEditable(tx, purchaseId);
        // Payments were made against this total; keep the currency stable.
        if (current.currencyCode !== input.currencyCode && (await tx.purchasePayment.count({ where: { purchaseOrderId: purchaseId } })) > 0) {
            throw HttpError.conflict("The currency cannot change after a payment", "INVALID_STATUS");
        }
        const { header, lines } = await buildPurchase(tx, input);
        await tx.purchaseItem.deleteMany({ where: { purchaseOrderId: purchaseId } });
        const updated = await tx.purchaseOrder.update({ where: { id: purchaseId }, data: { ...header, items: { create: lines } } });
        await tx.purchaseOrder.update({ where: { id: purchaseId }, data: { paymentStatus: paymentStatusOf(updated.totalKhr, updated.paidAmountKhr) } });
    });
    return loadPurchase(purchaseId);
}
export async function markOrdered(purchaseId) {
    const result = await prisma.purchaseOrder.updateMany({ where: { id: purchaseId, status: "DRAFT" }, data: { status: "ORDERED" } });
    if (result.count === 0)
        throw HttpError.conflict("Only draft orders can be marked as ordered", "INVALID_STATUS");
    return loadPurchase(purchaseId);
}
export async function cancelPurchase(purchaseId, actor) {
    await runInTransaction(async (tx) => {
        await getEditable(tx, purchaseId);
        if ((await tx.purchasePayment.count({ where: { purchaseOrderId: purchaseId } })) > 0)
            throw HttpError.conflict("This order has payments. Settle them with the supplier first.", "INVALID_STATUS");
        await tx.purchaseOrder.update({ where: { id: purchaseId }, data: { status: "CANCELLED" } });
        await audit(tx, { userId: actor.userId, action: "CANCEL", entityType: "purchase_order", entityId: purchaseId });
    });
    return loadPurchase(purchaseId);
}
export async function deletePurchase(purchaseId) {
    await runInTransaction(async (tx) => {
        const po = await getEditable(tx, purchaseId);
        if (po.status !== "DRAFT" || (await tx.purchasePayment.count({ where: { purchaseOrderId: purchaseId } })) > 0)
            throw HttpError.conflict("Only unpaid draft orders can be deleted", "INVALID_STATUS");
        await tx.purchaseItem.deleteMany({ where: { purchaseOrderId: purchaseId } });
        await tx.purchaseOrder.delete({ where: { id: purchaseId } });
    });
}
// ─── Receive goods ───────────────────────────────────────────────────────────
async function postReceipt(purchaseId, input, userId) {
    await runInTransaction(async (tx) => {
        // Lock the order so two people cannot receive the same goods twice.
        await tx.$queryRaw `SELECT id FROM purchase_orders WHERE id = ${purchaseId} FOR UPDATE`;
        const po = await tx.purchaseOrder.findUnique({ where: { id: purchaseId }, include: { items: { include: { product: true } } } });
        if (!po)
            throw HttpError.notFound("Purchase order not found");
        if (!["DRAFT", "ORDERED", "PARTIALLY_RECEIVED"].includes(po.status))
            throw HttpError.conflict(`A ${po.status.toLowerCase()} order cannot be received`, "INVALID_STATUS");
        const { timezone } = await storeContext(tx);
        // Spread order discount and tax over lines, so batch costs are true landed costs in KHR.
        const factor = po.subtotal.gt(0) ? po.totalAmount.div(po.subtotal) : D(1);
        const receipt = await tx.goodsReceipt.create({
            data: { receiptNo: await nextDocumentNo(tx, "GRN", timezone), purchaseOrderId: po.id, receivedAt: new Date(), receivedBy: userId, notes: input.notes ?? null, status: "POSTED" },
        });
        for (const line of input.items) {
            const item = po.items.find((i) => i.id === line.purchaseItemId);
            if (!item)
                throw HttpError.badRequest("That item is not on this order", "ITEM_NOT_FOUND");
            const quantityBase = D(line.quantity).mul(item.conversionToBaseSnapshot);
            const outstanding = item.quantityBase.sub(item.quantityReceivedBase);
            if (quantityBase.gt(outstanding)) {
                throw HttpError.badRequest(`Only ${outstanding.div(item.conversionToBaseSnapshot).toDecimalPlaces(3).toString()} of "${item.product.productName}" is still to receive`, "OVER_RECEIPT");
            }
            if (item.product.trackExpiry && !line.expiryDate)
                throw HttpError.badRequest(`Enter the expiry date for "${item.product.productName}"`, "EXPIRY_REQUIRED");
            const unitCostKhr = round4(item.unitCost.mul(factor).mul(po.exchangeRateToKhr).div(item.conversionToBaseSnapshot));
            const receiptItem = await tx.goodsReceiptItem.create({
                data: {
                    goodsReceiptId: receipt.id,
                    purchaseItemId: item.id,
                    productId: item.productId,
                    productUnitId: item.productUnitId,
                    quantityReceived: D(line.quantity),
                    quantityBase,
                    unitCostKhr,
                    batchNo: line.batchNo ?? null,
                    expiryDate: line.expiryDate ? new Date(line.expiryDate) : null,
                },
            });
            await addStock(tx, {
                warehouseId: po.warehouseId,
                productId: item.productId,
                quantity: quantityBase,
                unitCostKhr,
                type: "PURCHASE_IN",
                batch: { batchNo: line.batchNo ?? null, expiryDate: line.expiryDate ? new Date(line.expiryDate) : null, goodsReceiptItemId: receiptItem.id },
                referenceType: "GOODS_RECEIPT",
                referenceId: receipt.id,
                userId,
                notes: po.purchaseNo,
            });
            await tx.purchaseItem.update({ where: { id: item.id }, data: { quantityReceivedBase: { increment: quantityBase } } });
        }
        const items = await tx.purchaseItem.findMany({ where: { purchaseOrderId: po.id } });
        const complete = items.every((i) => i.quantityReceivedBase.gte(i.quantityBase));
        await tx.purchaseOrder.update({ where: { id: po.id }, data: { status: complete ? "RECEIVED" : "PARTIALLY_RECEIVED" } });
        await audit(tx, { userId, action: "RECEIVE", entityType: "purchase_order", entityId: po.id, newValues: { receiptNo: receipt.receiptNo, items: input.items } });
    });
}
export async function receiveGoods(purchaseId, input, actor) {
    await postReceipt(purchaseId, input, actor.userId);
    return loadPurchase(purchaseId);
}
/** Receives everything still outstanding (no batch numbers). Expiry-tracked items need the full form. */
export async function receiveAll(purchaseId, actor) {
    const po = await prisma.purchaseOrder.findUnique({ where: { id: purchaseId }, include: { items: { include: { product: true } } } });
    if (!po)
        throw HttpError.notFound("Purchase order not found");
    const items = po.items
        .filter((item) => item.quantityReceivedBase.lt(item.quantityBase))
        .map((item) => {
        if (item.product.trackExpiry)
            throw HttpError.badRequest(`"${item.product.productName}" needs an expiry date. Use Receive to enter it.`, "EXPIRY_REQUIRED");
        return { purchaseItemId: item.id, quantity: num(item.quantityBase.sub(item.quantityReceivedBase).div(item.conversionToBaseSnapshot)) };
    });
    if (items.length === 0)
        throw HttpError.conflict("Everything on this order has been received", "INVALID_STATUS");
    return receiveGoods(purchaseId, { items }, actor);
}
// ─── Supplier payments ───────────────────────────────────────────────────────
export async function payPurchase(purchaseId, input, actor) {
    const userId = actor.userId;
    await runInTransaction(async (tx) => {
        await tx.$queryRaw `SELECT id FROM purchase_orders WHERE id = ${purchaseId} FOR UPDATE`;
        const po = await tx.purchaseOrder.findUnique({ where: { id: purchaseId } });
        if (!po)
            throw HttpError.notFound("Purchase order not found");
        if (po.status === "CANCELLED")
            throw HttpError.conflict("This order was cancelled", "INVALID_STATUS");
        const returned = D((await tx.purchaseReturn.aggregate({ where: { purchaseOrderId: po.id, status: "POSTED" }, _sum: { totalKhr: true } }))._sum.totalKhr ?? 0);
        const owed = po.totalKhr.sub(returned);
        const exchangeRate = await rateToKhr(tx, input.currencyCode);
        const amountKhr = toKhr(input.amount, exchangeRate);
        // Allow a riel of rounding when paying a KHR total in USD.
        if (amountKhr.gt(owed.sub(po.paidAmountKhr).add(100)))
            throw HttpError.badRequest("This is more than the outstanding amount", "OVERPAYMENT");
        const { method, account } = await resolvePayment(tx, input.paymentMethodId, input.currencyCode, input.cashAccountId);
        const payment = await tx.purchasePayment.create({
            data: { purchaseOrderId: po.id, paymentMethodId: method.id, cashAccountId: account.id, amount: D(input.amount), currencyCode: input.currencyCode, exchangeRateToKhr: exchangeRate, amountKhr, referenceNo: input.referenceNo ?? null, paidAt: new Date(), paidBy: userId },
        });
        const paid = po.paidAmountKhr.add(amountKhr);
        await tx.purchaseOrder.update({ where: { id: po.id }, data: { paidAmountKhr: Prisma.Decimal.min(paid, owed.lt(0) ? ZERO : owed.add(100)), paymentStatus: paymentStatusOf(owed, paid) } });
        await recordCash(tx, { cashAccountId: account.id, type: "PURCHASE_PAYMENT", direction: "OUT", amount: D(input.amount), currencyCode: input.currencyCode, amountKhr, referenceType: "PURCHASE_PAYMENT", referenceId: payment.id, description: `${po.purchaseNo}${input.notes ? ` · ${input.notes}` : ""}`, userId });
        await audit(tx, { userId, action: "PAY", entityType: "purchase_order", entityId: po.id, newValues: input });
    });
    return loadPurchase(purchaseId);
}
// ─── Returns to supplier ─────────────────────────────────────────────────────
export async function returnToSupplier(purchaseId, input, actor) {
    const userId = actor.userId;
    await runInTransaction(async (tx) => {
        const po = await tx.purchaseOrder.findUnique({ where: { id: purchaseId } });
        if (!po)
            throw HttpError.notFound("Purchase order not found");
        const { timezone } = await storeContext(tx);
        const header = await tx.purchaseReturn.create({
            data: { returnNo: await nextDocumentNo(tx, "PRT", timezone), purchaseOrderId: po.id, returnedAt: new Date(), reason: input.reason ?? null, status: "POSTED", currencyCode: po.currencyCode, exchangeRateToKhr: po.exchangeRateToKhr, createdBy: userId },
        });
        let totalKhr = ZERO;
        for (const line of input.items) {
            const receiptItem = await tx.goodsReceiptItem.findUnique({ where: { id: line.goodsReceiptItemId }, include: { goodsReceipt: true, batches: true, returnItems: true, product: true } });
            if (!receiptItem || receiptItem.goodsReceipt.purchaseOrderId !== po.id)
                throw HttpError.badRequest("That item was not received on this order", "ITEM_NOT_FOUND");
            const alreadyReturned = receiptItem.returnItems.reduce((sum, r) => sum.add(r.quantityBase), ZERO);
            if (D(line.quantityBase).gt(receiptItem.quantityBase.sub(alreadyReturned)))
                throw HttpError.badRequest(`You cannot return more "${receiptItem.product.productName}" than was received`, "OVER_RETURN");
            const batch = receiptItem.batches[0];
            await removeStock(tx, {
                warehouseId: po.warehouseId,
                productId: receiptItem.productId,
                quantity: D(line.quantityBase),
                type: "PURCHASE_RETURN_OUT",
                batchId: batch?.id ?? null,
                excludeExpired: false,
                referenceType: "PURCHASE_RETURN",
                referenceId: header.id,
                userId,
                notes: po.purchaseNo,
            });
            const lineKhr = round2(D(line.quantityBase).mul(receiptItem.unitCostKhr));
            totalKhr = totalKhr.add(lineKhr);
            await tx.purchaseReturnItem.create({
                data: { purchaseReturnId: header.id, goodsReceiptItemId: receiptItem.id, productId: receiptItem.productId, batchId: batch?.id ?? null, quantityBase: D(line.quantityBase), unitCostKhr: receiptItem.unitCostKhr, lineTotal: lineKhr },
            });
        }
        await tx.purchaseReturn.update({ where: { id: header.id }, data: { totalKhr, totalAmount: round4(totalKhr.div(po.exchangeRateToKhr)) } });
        const returned = D((await tx.purchaseReturn.aggregate({ where: { purchaseOrderId: po.id, status: "POSTED" }, _sum: { totalKhr: true } }))._sum.totalKhr ?? 0);
        await tx.purchaseOrder.update({ where: { id: po.id }, data: { paymentStatus: paymentStatusOf(po.totalKhr.sub(returned), po.paidAmountKhr) } });
        await audit(tx, { userId, action: "RETURN", entityType: "purchase_order", entityId: po.id, newValues: input });
    });
    return loadPurchase(purchaseId);
}
//# sourceMappingURL=purchases.service.js.map