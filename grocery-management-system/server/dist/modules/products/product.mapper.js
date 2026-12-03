import { Prisma } from "@prisma/client";
import { num } from "../../lib/db.js";
export const productInclude = (warehouseId) => ({
    category: { select: { id: true, categoryName: true } },
    brand: { select: { id: true, brandName: true } },
    baseUnit: true,
    units: {
        where: { isActive: true },
        include: { unit: true, barcodes: { orderBy: [{ isPrimary: "desc" }, { id: "asc" }] }, prices: { where: { effectiveTo: null } } },
        orderBy: [{ isBaseUnit: "desc" }, { conversionToBase: "asc" }],
    },
    stocks: { where: { warehouseId }, select: { quantityOnHandBase: true, averageCostKhr: true } },
});
export function stockStatusOf(stock, reorderLevel) {
    const onHand = num(stock);
    if (onHand <= 0)
        return "out_of_stock";
    if (onHand <= num(reorderLevel))
        return "low_stock";
    return "in_stock";
}
function toProductUnit(row) {
    const price = (type) => {
        const current = row.prices.find((p) => p.priceType === type);
        return current ? { amount: num(current.unitPrice), currencyCode: current.currencyCode } : null;
    };
    return {
        id: row.id.toString(),
        unitId: row.unitId.toString(),
        unitName: row.unit.unitName,
        unitSymbol: row.unit.unitSymbol,
        allowsDecimal: row.unit.allowsDecimal,
        conversionToBase: num(row.conversionToBase),
        isBaseUnit: row.isBaseUnit,
        canPurchase: row.canPurchase,
        canSell: row.canSell,
        barcodes: row.barcodes.map((b) => b.barcode),
        retailPrice: price("RETAIL"),
        wholesalePrice: price("WHOLESALE"),
    };
}
export function toProduct(row) {
    const stock = row.stocks[0];
    const onHand = stock?.quantityOnHandBase ?? new Prisma.Decimal(0);
    return {
        id: row.id.toString(),
        sku: row.sku,
        name: row.productName,
        description: row.description,
        category: row.category ? { id: row.category.id.toString(), name: row.category.categoryName } : null,
        brand: row.brand ? { id: row.brand.id.toString(), name: row.brand.brandName } : null,
        baseUnit: { id: row.baseUnit.id.toString(), name: row.baseUnit.unitName, symbol: row.baseUnit.unitSymbol, allowsDecimal: row.baseUnit.allowsDecimal },
        taxRate: num(row.taxRate),
        reorderLevel: num(row.reorderLevelBase),
        trackExpiry: row.trackExpiry,
        allowNegativeStock: row.allowNegativeStock,
        isActive: row.isActive,
        stockOnHand: num(onHand),
        averageCostKhr: num(stock?.averageCostKhr),
        stockStatus: stockStatusOf(onHand, row.reorderLevelBase),
        units: row.units.map(toProductUnit),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    };
}
export const priceHistoryInclude = { productUnit: { include: { unit: { select: { unitSymbol: true } } } } };
export const toPriceHistory = (row) => ({
    id: row.id.toString(),
    unitSymbol: row.productUnit.unit.unitSymbol,
    priceType: row.priceType,
    amount: num(row.unitPrice),
    currencyCode: row.currencyCode,
    effectiveFrom: row.effectiveFrom.toISOString(),
    effectiveTo: row.effectiveTo?.toISOString() ?? null,
});
//# sourceMappingURL=product.mapper.js.map