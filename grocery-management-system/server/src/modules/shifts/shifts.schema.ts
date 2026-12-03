import { SHIFT_STATUSES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { currency, dateRangeQuery, money, optionalId, optionalText, positiveMoney, requiredText } from "../../lib/validators.js";

export const shiftListSchema = paginationQuerySchema.extend({ status: z.enum(SHIFT_STATUSES).optional(), userId: optionalId("user") }).and(dateRangeQuery);
export type ShiftListQuery = z.infer<typeof shiftListSchema>;

export const openShiftSchema = z.object({
  openingFloatKhr: money("Opening float (riel)"),
  openingFloatUsd: money("Opening float (dollars)").default(0),
  deviceUuid: z.uuid().nullable().optional(),
  notes: optionalText(255),
});
export type OpenShiftInput = z.infer<typeof openShiftSchema>;

export const shiftCashSchema = z.object({ direction: z.enum(["IN", "OUT"]), amount: positiveMoney(), currencyCode: currency, description: requiredText("Reason", 255) });
export type ShiftCashInput = z.infer<typeof shiftCashSchema>;

export const closeShiftSchema = z.object({
  countedKhr: money("Counted riel"),
  countedUsd: money("Counted dollars").default(0),
  notes: optionalText(255),
  /** Post over/short to the drawer accounts so their balances match the count (default). */
  postDifference: z.boolean().default(true),
});
export type CloseShiftInput = z.infer<typeof closeShiftSchema>;
