import { PAYMENT_STATUSES, PURCHASE_STATUSES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { currency, day, id, money, optionalId, optionalText, positiveMoney, quantity, rate, searchText } from "../../lib/validators.js";

export const purchaseListSchema = paginationQuerySchema.extend({
  search: searchText,
  status: z.enum(PURCHASE_STATUSES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  supplierId: optionalId("supplier"),
});
export type PurchaseListQuery = z.infer<typeof purchaseListSchema>;

export const purchaseSchema = z.object({
  supplierId: id("supplier"),
  orderDate: day.optional(),
  expectedAt: day.nullable().optional(),
  currencyCode: currency,
  exchangeRate: rate.optional(),
  discount: money("Discount").default(0),
  tax: money("Tax").default(0),
  notes: optionalText(2000),
  items: z.array(z.object({ productUnitId: id("unit"), quantity: quantity(), unitCost: money("Unit cost") })).min(1, "Add at least one item").max(300),
});
export type PurchaseInput = z.infer<typeof purchaseSchema>;

export const receiveSchema = z.object({
  notes: optionalText(1000),
  items: z
    .array(z.object({ purchaseItemId: id("item"), quantity: quantity(), batchNo: optionalText(80), expiryDate: day.nullable().optional() }))
    .min(1, "Enter at least one quantity received"),
});
export type ReceiveInput = z.infer<typeof receiveSchema>;

export const purchasePaymentSchema = z.object({ paymentMethodId: id("payment method"), cashAccountId: optionalId("cash account"), amount: positiveMoney(), currencyCode: currency, referenceNo: optionalText(100), notes: optionalText(255) });
export type PurchasePaymentInput = z.infer<typeof purchasePaymentSchema>;

export const purchaseReturnSchema = z.object({
  reason: optionalText(255),
  items: z.array(z.object({ goodsReceiptItemId: id("receipt item"), quantityBase: quantity() })).min(1, "Choose what to return"),
});
export type PurchaseReturnInput = z.infer<typeof purchaseReturnSchema>;
