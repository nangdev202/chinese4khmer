import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";
import { audit, D, runInTransaction, storeContext } from "../../lib/db.js";
import { HttpError } from "../../lib/http-error.js";
import { addStock } from "../../lib/stock.js";
import { importRowSchema } from "./products.schema.js";
import { syncPrices, syncUnits } from "./products.service.js";
async function findOrCreateByName(tx, kind, name) {
    if (kind === "category") {
        const found = await tx.category.findFirst({ where: { categoryName: name } });
        return (found ?? (await tx.category.create({ data: { categoryName: name } }))).id;
    }
    const found = await tx.brand.findFirst({ where: { brandName: name } });
    return (found ?? (await tx.brand.create({ data: { brandName: name } }))).id;
}
/**
 * Creates (or optionally updates) products from spreadsheet rows, one base unit each. Rows are
 * independent: a bad row is reported and the rest still import. Units are matched by name or symbol.
 */
export async function importProducts(input, actor) {
    const userId = actor.userId;
    const { warehouseId } = await storeContext();
    const units = await prisma.unit.findMany();
    const unitByName = new Map();
    for (const unit of units) {
        unitByName.set(unit.unitName.toLowerCase(), unit);
        unitByName.set(unit.unitSymbol.toLowerCase(), unit);
    }
    const result = { dryRun: input.dryRun, created: 0, updated: 0, skipped: 0, rows: [] };
    const seenSkus = new Set();
    for (const [index, raw] of input.rows.entries()) {
        const rowNo = index + 1;
        const parsed = importRowSchema.safeParse(raw);
        if (!parsed.success) {
            const issue = parsed.error.issues[0];
            result.rows.push({ row: rowNo, sku: String(raw?.sku ?? ""), status: "ERROR", message: `${issue.path.join(".") || "row"}: ${issue.message}` });
            continue;
        }
        const row = parsed.data;
        const report = (status, message = null) => result.rows.push({ row: rowNo, sku: row.sku, status, message });
        try {
            if (seenSkus.has(row.sku))
                throw HttpError.badRequest("This SKU appears earlier in the file", "DUPLICATE_SKU");
            seenSkus.add(row.sku);
            const unit = unitByName.get(row.unit.toLowerCase());
            if (!unit)
                throw HttpError.badRequest(`Unknown unit "${row.unit}". Add it under Settings → Units first.`, "UNKNOWN_UNIT");
            const barcodeValue = row.barcode || null;
            const existing = await prisma.product.findUnique({ where: { sku: row.sku }, include: { units: { where: { isBaseUnit: true } } } });
            if (barcodeValue) {
                const owner = await prisma.productBarcode.findUnique({ where: { barcode: barcodeValue }, include: { productUnit: { select: { productId: true } } } });
                if (owner && owner.productUnit.productId !== existing?.id)
                    throw HttpError.badRequest(`Barcode ${barcodeValue} already belongs to another product`, "DUPLICATE_BARCODE");
            }
            const opening = row.openingQuantity && row.openingQuantity > 0 ? row.openingQuantity : null;
            if (opening && !existing) {
                if (row.unitCostKhr == null)
                    throw HttpError.badRequest("Enter the unit cost of the opening stock", "COST_REQUIRED");
                if (row.trackExpiry && !row.expiryDate)
                    throw HttpError.badRequest("Enter the expiry date of the opening stock", "EXPIRY_REQUIRED");
                if (!unit.allowsDecimal && !Number.isInteger(opening))
                    throw HttpError.badRequest(`Opening stock must be whole ${unit.unitName.toLowerCase()}s`, "WHOLE_UNITS_ONLY");
            }
            if (existing && !input.updateExisting) {
                result.skipped++;
                report("SKIPPED", "SKU already exists");
                continue;
            }
            if (existing && existing.baseUnitId !== unit.id)
                throw HttpError.badRequest("The unit differs from the existing product's base unit", "BASE_UNIT_LOCKED");
            if (input.dryRun) {
                if (existing)
                    result.updated++;
                else
                    result.created++;
                report(existing ? "UPDATED" : "CREATED", "Dry run: not saved");
                continue;
            }
            const unitInput = { unitId: unit.id, conversionToBase: 1, isBaseUnit: true, canPurchase: true, canSell: true, barcodes: barcodeValue ? [barcodeValue] : [], priceCurrency: row.priceCurrency, retailPrice: row.retailPrice, wholesalePrice: row.wholesalePrice };
            await runInTransaction(async (tx) => {
                const categoryId = row.category ? await findOrCreateByName(tx, "category", row.category) : undefined;
                const brandId = row.brand ? await findOrCreateByName(tx, "brand", row.brand) : undefined;
                if (existing) {
                    await tx.product.update({ where: { id: existing.id }, data: { productName: row.name, categoryId, brandId, taxRate: D(row.taxRate), reorderLevelBase: D(row.reorderLevel), trackExpiry: row.trackExpiry } });
                    const baseUnit = existing.units[0];
                    if (baseUnit) {
                        if (barcodeValue)
                            await tx.productBarcode.upsert({ where: { barcode: barcodeValue }, create: { productUnitId: baseUnit.id, barcode: barcodeValue }, update: {} });
                        await syncPrices(tx, baseUnit.id, unitInput, new Date());
                    }
                    await audit(tx, { userId, action: "IMPORT_UPDATE", entityType: "product", entityId: existing.id, newValues: row });
                    return;
                }
                const product = await tx.product.create({
                    data: { sku: row.sku, productName: row.name, categoryId: categoryId ?? null, brandId: brandId ?? null, baseUnitId: unit.id, taxRate: D(row.taxRate), reorderLevelBase: D(row.reorderLevel), trackExpiry: row.trackExpiry },
                });
                await syncUnits(tx, product.id, [unitInput]);
                if (opening) {
                    await addStock(tx, {
                        warehouseId,
                        productId: product.id,
                        quantity: D(opening),
                        unitCostKhr: D(row.unitCostKhr ?? 0),
                        type: "OPENING",
                        batch: { expiryDate: row.expiryDate ? new Date(row.expiryDate) : null },
                        referenceType: "PRODUCT",
                        referenceId: product.id,
                        userId,
                        notes: "Opening stock (import)",
                    });
                }
                await audit(tx, { userId, action: "IMPORT_CREATE", entityType: "product", entityId: product.id, newValues: row });
            });
            if (existing)
                result.updated++;
            else
                result.created++;
            report(existing ? "UPDATED" : "CREATED");
        }
        catch (error) {
            if (!(error instanceof HttpError) && !(error instanceof Prisma.PrismaClientKnownRequestError))
                throw error;
            report("ERROR", error instanceof HttpError ? error.message : error.code === "P2002" ? "A unique value (SKU or barcode) already exists" : error.message);
        }
    }
    return result;
}
//# sourceMappingURL=products.import.js.map