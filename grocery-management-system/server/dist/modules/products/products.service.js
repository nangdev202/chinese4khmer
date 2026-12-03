import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, num, roundKhr, runInTransaction, storeContext } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { buildPaginationMeta, toSkipTake } from "../../lib/pagination.js";
import { addStock } from "../../lib/stock.js";
import { priceHistoryInclude, productInclude, toPriceHistory, toProduct } from "./product.mapper.js";
// ─── Reads ───────────────────────────────────────────────────────────────────
/** Stock filters compare stock with each product's reorder level, which needs SQL. */
async function idsByStockStatus(status, warehouseId) {
    const condition = status === "out_of_stock"
        ? Prisma.sql `COALESCE(s.quantity_on_hand_base, 0) <= 0`
        : status === "low_stock"
            ? Prisma.sql `COALESCE(s.quantity_on_hand_base, 0) > 0 AND COALESCE(s.quantity_on_hand_base, 0) <= p.reorder_level_base`
            : Prisma.sql `COALESCE(s.quantity_on_hand_base, 0) > p.reorder_level_base`;
    const rows = await prisma.$queryRaw `
    SELECT p.id FROM products p
    LEFT JOIN inventory_stocks s ON s.product_id = p.id AND s.warehouse_id = ${warehouseId}
    WHERE ${condition}`;
    return rows.map((row) => row.id);
}
export async function listProducts(query) {
    const { warehouseId } = await storeContext();
    const search = query.search;
    const where = {
        isActive: query.active,
        trackExpiry: query.trackExpiry,
        categoryId: query.categoryId ?? undefined,
        brandId: query.brandId ?? undefined,
        id: query.stock !== "all" ? { in: await idsByStockStatus(query.stock, warehouseId) } : undefined,
        OR: search ? [{ productName: { contains: search } }, { sku: { contains: search } }, { units: { some: { barcodes: { some: { barcode: search } } } } }] : undefined,
    };
    const orderBy = query.sort === "sku" ? { sku: "asc" } : query.sort === "updated" ? { updatedAt: "desc" } : { productName: "asc" };
    const [rows, total] = await Promise.all([prisma.product.findMany({ where, include: productInclude(warehouseId), orderBy, ...toSkipTake(query) }), prisma.product.count({ where })]);
    let products = rows.map(toProduct);
    if (query.sort === "stock")
        products = products.sort((a, b) => a.stockOnHand - b.stockOnHand);
    return { data: products, meta: buildPaginationMeta(query, total) };
}
/** Every active product with a sellable unit, for the POS's local (offline-capable) catalog. */
export async function posCatalog() {
    const { warehouseId } = await storeContext();
    const rows = await prisma.product.findMany({ where: { isActive: true, units: { some: { canSell: true, isActive: true } } }, include: productInclude(warehouseId), orderBy: { productName: "asc" } });
    return rows.map(toProduct);
}
/** Exact barcode (any unit) or SKU (base unit) match, for scanners. */
export async function lookupProduct(code) {
    const { warehouseId } = await storeContext();
    const barcode = await prisma.productBarcode.findUnique({ where: { barcode: code }, include: { productUnit: true } });
    const product = barcode
        ? await prisma.product.findUnique({ where: { id: barcode.productUnit.productId }, include: productInclude(warehouseId) })
        : await prisma.product.findUnique({ where: { sku: code }, include: productInclude(warehouseId) });
    if (!product || !product.isActive)
        throw HttpError.notFound(`No active product with barcode or SKU "${code}"`, "PRODUCT_NOT_FOUND");
    const unitId = barcode?.productUnitId ?? product.units.find((u) => u.isBaseUnit)?.id;
    return { product: toProduct(product), productUnitId: unitId.toString() };
}
export async function getProduct(productId) {
    const { warehouseId } = await storeContext();
    const row = await prisma.product.findUnique({ where: { id: productId }, include: productInclude(warehouseId) });
    if (!row)
        throw HttpError.notFound("Product not found");
    return toProduct(row);
}
export async function priceHistory(productId) {
    const rows = await prisma.productPrice.findMany({ where: { productUnit: { productId } }, include: priceHistoryInclude, orderBy: [{ effectiveFrom: "desc" }, { id: "desc" }], take: 200 });
    return rows.map(toPriceHistory);
}
/** The base unit is required with conversion 1; units and barcodes must not repeat. */
function normalizeUnits(input) {
    const seen = new Set();
    const barcodes = new Set();
    for (const unit of input.units) {
        if (seen.has(unit.unitId))
            throw HttpError.badRequest("Each unit can only be listed once", "DUPLICATE_UNIT");
        seen.add(unit.unitId);
        for (const code of unit.barcodes) {
            if (barcodes.has(code))
                throw HttpError.badRequest(`Barcode ${code} is listed twice`, "DUPLICATE_BARCODE");
            barcodes.add(code);
        }
    }
    if (!input.units.some((u) => u.unitId === input.baseUnitId))
        throw HttpError.badRequest("Include the base unit in the unit list", "BASE_UNIT_MISSING");
    return input.units.map((unit) => ({ ...unit, conversionToBase: unit.unitId === input.baseUnitId ? 1 : unit.conversionToBase, isBaseUnit: unit.unitId === input.baseUnitId }));
}
/** Closes changed prices and starts new ones, so history (and old receipts) stay accurate. */
export async function syncPrices(tx, productUnitId, unit, now) {
    for (const [type, amount] of [
        ["RETAIL", unit.retailPrice],
        ["WHOLESALE", unit.wholesalePrice],
    ]) {
        if (amount === undefined)
            continue;
        const current = await tx.productPrice.findFirst({ where: { productUnitId, priceType: type, effectiveTo: null } });
        const unchanged = current && amount !== null && current.unitPrice.eq(amount) && current.currencyCode === unit.priceCurrency;
        if (unchanged || (!current && amount === null))
            continue;
        if (current)
            await tx.productPrice.update({ where: { id: current.id }, data: { effectiveTo: now } });
        if (amount !== null)
            await tx.productPrice.create({ data: { productUnitId, priceType: type, currencyCode: unit.priceCurrency, unitPrice: D(amount), effectiveFrom: now } });
    }
}
export async function syncUnits(tx, productId, units) {
    const now = new Date();
    const existing = await tx.productUnit.findMany({ where: { productId } });
    for (const unit of units) {
        const found = existing.find((e) => e.unitId === unit.unitId);
        if (found && !found.conversionToBase.eq(unit.conversionToBase)) {
            const used = (await tx.saleItem.count({ where: { productUnitId: found.id } })) + (await tx.purchaseItem.count({ where: { productUnitId: found.id } }));
            if (used > 0 && !found.isBaseUnit)
                throw HttpError.conflict("A unit's conversion cannot change after it was bought or sold. Add a new unit instead.", "UNIT_IN_USE");
        }
        const row = found
            ? await tx.productUnit.update({ where: { id: found.id }, data: { conversionToBase: unit.conversionToBase, isBaseUnit: unit.isBaseUnit, canPurchase: unit.canPurchase, canSell: unit.canSell, isActive: true } })
            : await tx.productUnit.create({ data: { productId, unitId: unit.unitId, conversionToBase: unit.conversionToBase, isBaseUnit: unit.isBaseUnit, canPurchase: unit.canPurchase, canSell: unit.canSell } });
        await tx.productBarcode.deleteMany({ where: { productUnitId: row.id, barcode: { notIn: unit.barcodes } } });
        for (const [index, code] of unit.barcodes.entries()) {
            await tx.productBarcode.upsert({ where: { barcode: code }, create: { productUnitId: row.id, barcode: code, isPrimary: index === 0 }, update: { productUnitId: row.id, isPrimary: index === 0 } });
        }
        await syncPrices(tx, row.id, unit, now);
    }
    // Units no longer listed are deactivated (history may reference them).
    await tx.productUnit.updateMany({ where: { productId, unitId: { notIn: units.map((u) => u.unitId) } }, data: { isActive: false } });
}
// ─── Writes ──────────────────────────────────────────────────────────────────
export async function createProduct(input, actor) {
    const units = normalizeUnits(input);
    const { warehouseId } = await storeContext();
    const productId = await runInTransaction(async (tx) => {
        const product = await tx.product.create({
            data: {
                sku: input.sku,
                productName: input.name,
                description: input.description ?? null,
                categoryId: input.categoryId ?? null,
                brandId: input.brandId ?? null,
                baseUnitId: input.baseUnitId,
                taxRate: D(input.taxRate),
                reorderLevelBase: D(input.reorderLevel),
                trackExpiry: input.trackExpiry,
                allowNegativeStock: input.allowNegativeStock,
                isActive: input.isActive,
            },
        });
        await syncUnits(tx, product.id, units);
        if (input.openingStock) {
            if (input.trackExpiry && !input.openingStock.expiryDate)
                throw HttpError.badRequest("Enter the expiry date of the opening stock", "EXPIRY_REQUIRED");
            await addStock(tx, {
                warehouseId,
                productId: product.id,
                quantity: D(input.openingStock.quantity),
                unitCostKhr: D(input.openingStock.unitCostKhr),
                type: "OPENING",
                batch: { batchNo: input.openingStock.batchNo ?? null, expiryDate: input.openingStock.expiryDate ? new Date(input.openingStock.expiryDate) : null },
                referenceType: "PRODUCT",
                referenceId: product.id,
                userId: actor.userId,
                notes: "Opening stock",
            });
        }
        await audit(tx, { userId: actor.userId, action: "CREATE", entityType: "product", entityId: product.id, newValues: { sku: input.sku, name: input.name, units: input.units }, ipAddress: actor.ip });
        return product.id;
    });
    return getProduct(productId);
}
export async function updateProduct(productId, input, actor) {
    const { warehouseId } = await storeContext();
    const before = await prisma.product.findUnique({ where: { id: productId }, include: productInclude(warehouseId) });
    if (!before)
        throw HttpError.notFound("Product not found");
    const baseUnitId = input.baseUnitId ?? before.baseUnitId;
    if (baseUnitId !== before.baseUnitId && (await prisma.inventoryMovement.count({ where: { productId } })) > 0) {
        throw HttpError.conflict("The base unit cannot change once the product has stock history", "BASE_UNIT_LOCKED");
    }
    await runInTransaction(async (tx) => {
        await tx.product.update({
            where: { id: productId },
            data: {
                sku: input.sku,
                productName: input.name,
                description: input.description,
                categoryId: input.categoryId,
                brandId: input.brandId,
                baseUnitId: input.baseUnitId,
                taxRate: input.taxRate === undefined ? undefined : D(input.taxRate),
                reorderLevelBase: input.reorderLevel === undefined ? undefined : D(input.reorderLevel),
                trackExpiry: input.trackExpiry,
                allowNegativeStock: input.allowNegativeStock,
                isActive: input.isActive,
            },
        });
        if (input.units)
            await syncUnits(tx, productId, normalizeUnits({ units: input.units, baseUnitId }));
    });
    const after = await getProduct(productId);
    await audit(prisma, { userId: actor.userId, action: "UPDATE", entityType: "product", entityId: productId, oldValues: toProduct(before), newValues: after, ipAddress: actor.ip });
    return after;
}
/** Only products with no history can be deleted; others should be deactivated. */
export async function deleteProduct(productId, actor) {
    const history = (await prisma.inventoryMovement.count({ where: { productId } })) + (await prisma.saleItem.count({ where: { productId } })) + (await prisma.purchaseItem.count({ where: { productId } }));
    if (history > 0)
        throw HttpError.conflict("This product has stock, sales or purchase history. Deactivate it instead.", "PRODUCT_IN_USE");
    await runInTransaction(async (tx) => {
        const unitIds = (await tx.productUnit.findMany({ where: { productId }, select: { id: true } })).map((u) => u.id);
        await tx.productPrice.deleteMany({ where: { productUnitId: { in: unitIds } } });
        await tx.productBarcode.deleteMany({ where: { productUnitId: { in: unitIds } } });
        await tx.productUnit.deleteMany({ where: { productId } });
        await tx.inventoryStock.deleteMany({ where: { productId } });
        await tx.product.delete({ where: { id: productId } });
    });
    await audit(prisma, { userId: actor.userId, action: "DELETE", entityType: "product", entityId: productId, ipAddress: actor.ip });
}
/** Raises or lowers current prices by a percentage (e.g. a supplier price rise), keeping history. */
export async function bulkChangePrices(input, actor) {
    const { settings } = await storeContext();
    const step = input.roundTo ?? settings.khrRounding;
    const prices = await prisma.productPrice.findMany({
        where: {
            priceType: input.priceType,
            effectiveTo: null,
            productUnit: { isActive: true, product: { id: input.productIds?.length ? { in: input.productIds } : undefined, categoryId: input.categoryId ?? undefined } },
        },
        include: { productUnit: { include: { unit: true, product: { select: { productName: true, sku: true } } } } },
    });
    const factor = D(1).add(D(input.percent).div(100));
    const changes = prices.map((price) => {
        const raised = price.unitPrice.mul(factor);
        const next = price.currencyCode === "KHR" ? roundKhr(raised, step) : raised.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
        return { price, next: Prisma.Decimal.max(next, 0) };
    });
    if (!input.dryRun) {
        const now = new Date();
        await runInTransaction(async (tx) => {
            for (const { price, next } of changes) {
                if (next.eq(price.unitPrice))
                    continue;
                await tx.productPrice.update({ where: { id: price.id }, data: { effectiveTo: now } });
                await tx.productPrice.create({ data: { productUnitId: price.productUnitId, priceType: price.priceType, currencyCode: price.currencyCode, unitPrice: next, effectiveFrom: now } });
            }
            await audit(tx, { userId: actor.userId, action: "BULK_PRICE", entityType: "product_price", newValues: { ...input, changed: changes.length }, ipAddress: actor.ip });
        });
    }
    return {
        dryRun: input.dryRun,
        changed: changes.filter((c) => !c.next.eq(c.price.unitPrice)).length,
        items: changes.slice(0, 200).map(({ price, next }) => ({
            sku: price.productUnit.product.sku,
            name: price.productUnit.product.productName,
            unitSymbol: price.productUnit.unit.unitSymbol,
            currencyCode: price.currencyCode,
            before: num(price.unitPrice),
            after: num(next),
        })),
    };
}
//# sourceMappingURL=products.service.js.map