import { CASH_TRANSACTION_TYPES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { dateRangeQuery, id, optionalId, positiveMoney, requiredText, searchText } from "../../lib/validators.js";

export const transactionListSchema = paginationQuerySchema
  .extend({ cashAccountId: optionalId("account"), type: z.enum(CASH_TRANSACTION_TYPES).optional(), direction: z.enum(["IN", "OUT"]).optional(), search: searchText })
  .and(dateRangeQuery);
export type TransactionListQuery = z.infer<typeof transactionListSchema>;

export const manualSchema = z.object({
  cashAccountId: id("account"),
  direction: z.enum(["IN", "OUT"]),
  type: z.enum(["OPENING", "OTHER_IN", "OTHER_OUT"]).optional(),
  amount: positiveMoney(),
  description: requiredText("Description", 255),
});
export type ManualInput = z.infer<typeof manualSchema>;

export const transferSchema = z.object({
  fromAccountId: id("account"),
  toAccountId: id("account"),
  amount: positiveMoney(),
  description: z.string().trim().max(200).optional(),
});
export type TransferInput = z.infer<typeof transferSchema>;
