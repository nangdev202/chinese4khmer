import { num } from "../../lib/db.js";
export const rateInclude = { creator: { select: { fullName: true } } };
export const toRate = (row) => ({
    id: row.id.toString(),
    from: row.fromCurrencyCode,
    to: row.toCurrencyCode,
    rate: num(row.rate),
    effectiveAt: row.effectiveAt.toISOString(),
    source: row.source,
    createdBy: row.creator?.fullName ?? null,
});
export const toMethod = (row) => ({
    id: row.id.toString(),
    code: row.methodCode,
    name: row.methodName,
    accountType: row.cashAccountType,
    isActive: row.isActive,
});
export const toCurrency = (row) => ({ code: row.currencyCode, name: row.currencyName, symbol: row.symbol, decimalPlaces: row.decimalPlaces });
export const toWarehouse = (row) => ({ id: row.id.toString(), code: row.warehouseCode, name: row.warehouseName, isDefault: row.isDefault });
//# sourceMappingURL=settings.mapper.js.map