import type { Currency, ExchangeRate, PaymentMethod, Warehouse } from "@grocery/shared";
import type { Prisma } from "@prisma/client";
import { num } from "../../lib/db.js";

export const rateInclude = { creator: { select: { fullName: true } } } satisfies Prisma.ExchangeRateInclude;

export const toRate = (row: Prisma.ExchangeRateGetPayload<{ include: typeof rateInclude }>): ExchangeRate => ({
  id: row.id.toString(),
  from: row.fromCurrencyCode,
  to: row.toCurrencyCode,
  rate: num(row.rate),
  effectiveAt: row.effectiveAt.toISOString(),
  source: row.source,
  createdBy: row.creator?.fullName ?? null,
});

export const toMethod = (row: Prisma.PaymentMethodGetPayload<object>): PaymentMethod => ({
  id: row.id.toString(),
  code: row.methodCode,
  name: row.methodName,
  accountType: row.cashAccountType,
  isActive: row.isActive,
});

export const toCurrency = (row: Prisma.CurrencyGetPayload<object>): Currency => ({ code: row.currencyCode, name: row.currencyName, symbol: row.symbol, decimalPlaces: row.decimalPlaces });

export const toWarehouse = (row: Prisma.WarehouseGetPayload<object>): Warehouse => ({ id: row.id.toString(), code: row.warehouseCode, name: row.warehouseName, isDefault: row.isDefault });
