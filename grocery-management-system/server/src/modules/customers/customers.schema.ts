import { PRICE_TYPES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { booleanQuery, currency, id, money, optionalEmail, optionalText, positiveMoney, requiredText, searchText } from "../../lib/validators.js";

export const customerListSchema = paginationQuerySchema.extend({ search: searchText, active: booleanQuery, owing: booleanQuery });
export type CustomerListQuery = z.infer<typeof customerListSchema>;

export const customerSchema = z.object({
  code: z.string().trim().toUpperCase().max(40).optional(),
  name: requiredText("Name", 150),
  phone: optionalText(30),
  email: optionalEmail,
  address: optionalText(500),
  priceType: z.enum(PRICE_TYPES).default("RETAIL"),
  creditLimitKhr: money("Credit limit").default(0),
  openingBalanceKhr: money("Opening balance").default(0),
  notes: optionalText(2000),
  isActive: z.boolean().optional(),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const collectSchema = z.object({ paymentMethodId: id("payment method"), amount: positiveMoney(), currencyCode: currency, referenceNo: optionalText(100), notes: optionalText(255) });
export type CollectInput = z.infer<typeof collectSchema>;
