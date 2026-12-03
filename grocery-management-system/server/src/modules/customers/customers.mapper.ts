import type { Customer } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { D, num } from "../../lib/db.js";

export type CustomerTotals = { count: number; totalKhr: Prisma.Decimal | null; refundedKhr: Prisma.Decimal | null; lastSaleAt: Date | null };

export function toCustomer(row: Prisma.CustomerGetPayload<object>, balance: Prisma.Decimal | undefined, totals?: CustomerTotals): Customer {
  return {
    id: row.id.toString(),
    code: row.customerCode,
    name: row.customerName,
    phone: row.phone,
    email: row.email,
    address: row.address,
    priceType: row.priceType,
    creditLimitKhr: num(row.creditLimitKhr),
    openingBalanceKhr: num(row.openingBalanceKhr),
    balanceKhr: num(balance),
    notes: row.notes,
    isActive: row.isActive,
    saleCount: totals?.count ?? 0,
    totalSpentKhr: num(D(totals?.totalKhr ?? 0).sub(totals?.refundedKhr ?? 0)),
    lastSaleAt: totals?.lastSaleAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
