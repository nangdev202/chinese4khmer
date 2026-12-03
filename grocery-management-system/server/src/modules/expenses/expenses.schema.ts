import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { currency, dateRangeQuery, day, id, optionalId, optionalText, positiveMoney, requiredText, searchText } from "../../lib/validators.js";

export const expenseCategorySchema = z.object({ name: requiredText("Name", 100), description: optionalText(255), isActive: z.boolean().optional() });
export type ExpenseCategoryInput = z.infer<typeof expenseCategorySchema>;

export const expenseListSchema = paginationQuerySchema
  .extend({ search: searchText, categoryId: optionalId("category"), status: z.enum(["POSTED", "VOIDED", "all"]).default("POSTED") })
  .and(dateRangeQuery);
export type ExpenseListQuery = z.infer<typeof expenseListSchema>;

export const expenseSchema = z.object({
  expenseCategoryId: id("category"),
  paymentMethodId: id("payment method"),
  cashAccountId: optionalId("cash account"),
  expenseDate: day,
  description: requiredText("Description", 255),
  amount: positiveMoney(),
  currencyCode: currency,
});
export type ExpenseInput = z.infer<typeof expenseSchema>;

/** Only descriptive fields can change; amounts are corrected by voiding and re-entering. */
export const expenseUpdateSchema = expenseSchema.pick({ expenseCategoryId: true, description: true }).partial();
export type ExpenseUpdateInput = z.infer<typeof expenseUpdateSchema>;

export const voidSchema = z.object({ reason: z.string().trim().min(3, "Give a reason").max(255) });
export type VoidInput = z.infer<typeof voidSchema>;
