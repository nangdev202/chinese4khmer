import { num } from "../../lib/db.js";
export function toSupplier(row, balance) {
    return {
        id: row.id.toString(),
        code: row.supplierCode,
        name: row.supplierName,
        contactPerson: row.contactPerson,
        phone: row.phone,
        email: row.email,
        address: row.address,
        openingBalanceKhr: num(row.openingBalanceKhr),
        balanceKhr: num(row.openingBalanceKhr.add(balance?.balance ?? 0).toDecimalPlaces(2)),
        isActive: row.isActive,
        purchaseCount: balance?.orders ?? 0,
        createdAt: row.createdAt.toISOString(),
    };
}
//# sourceMappingURL=suppliers.mapper.js.map