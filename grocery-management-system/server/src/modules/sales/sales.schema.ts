import { PAYMENT_STATUSES, PRICE_TYPES, RESTOCK_CONDITIONS, SALE_STATUSES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { currency, dateRangeQuery, id, money, optionalId, optionalText, positiveMoney, quantity, searchText } from "../../lib/validators.js";

export const paymentSchema = z.object({
  paymentMethodId: id("payment method"),
  amount: positiveMoney(),
  currencyCode: currency,
  referenceNo: optionalText(100),
  notes: optionalText(255),
});
export type SalePaymentInput = z.infer<typeof paymentSchema>;

export const saleSchema = z.object({
  clientTransactionId: z.uuid("clientTransactionId must be a UUID").optional(),
  customerId: optionalId("customer"),
  saleType: z.enum(PRICE_TYPES).optional(),
  items: z.array(z.object({ productUnitId: id("unit"), quantity: quantity(), discount: money("Line discount").default(0) })).min(1, "Add at least one item").max(300),
  discount: money("Discount").default(0),
  payments: z.array(paymentSchema).max(10).default([]),
  notes: optionalText(500),
  soldAt: z.iso.datetime({ offset: true }).optional(),
  deviceUuid: z.uuid().optional(),
  couponCode: z.string().trim().max(40).nullish(),
});
export type SaleInput = z.infer<typeof saleSchema>;

export const quoteSchema = saleSchema.pick({ customerId: true, saleType: true, items: true, discount: true, couponCode: true });
export type QuoteInput = Pick<SaleInput, "customerId" | "saleType" | "items" | "discount" | "soldAt" | "couponCode">;

export const saleListSchema = paginationQuerySchema
  .extend({
    search: searchText,
    status: z.enum(SALE_STATUSES).optional(),
    paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
    customerId: optionalId("customer"),
    cashier: z.enum(["me", "all"]).default("all"),
  })
  .and(dateRangeQuery);
export type SaleListQuery = z.infer<typeof saleListSchema>;

export const returnSchema = z.object({
  reason: optionalText(255),
  items: z.array(z.object({ saleItemId: id("item"), quantity: quantity(), condition: z.enum(RESTOCK_CONDITIONS) })).min(1, "Choose items to return"),
  paymentMethodId: optionalId("payment method"),
});
export type ReturnInput = z.infer<typeof returnSchema>;

export const voidSchema = z.object({ reason: z.string().trim().min(3, "Give a reason for voiding").max(255) });
export type VoidInput = z.infer<typeof voidSchema>;

export const syncSchema = z.object({
  deviceUuid: z.uuid(),
  deviceName: z.string().trim().min(1).max(120).default("POS"),
  operations: z.array(z.object({ clientOperationId: z.uuid(), payload: saleSchema })).min(1).max(100),
});
export type SyncInput = z.infer<typeof syncSchema>;
