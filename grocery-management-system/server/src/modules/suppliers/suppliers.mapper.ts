import type { Supplier } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { num } from "../../lib/db.js";

export type SupplierBalance = { balance: Prisma.Decimal; orders: number };

export function toSupplier(row: Prisma.SupplierGetPayload<object>, balance?: SupplierBalance): Supplier {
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
