import { SHIFT_STATUSES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { currency, dateRangeQuery, money, optionalId, optionalText, positiveMoney, requiredText } from "../../lib/validators.js";
export const shiftListSchema = paginationQuerySchema.extend({ status: z.enum(SHIFT_STATUSES).optional(), userId: optionalId("user") }).and(dateRangeQuery);
export const openShiftSchema = z.object({
    openingFloatKhr: money("Opening float (riel)"),
    openingFloatUsd: money("Opening float (dollars)").default(0),
    deviceUuid: z.uuid().nullable().optional(),
    notes: optionalText(255),
});
export const shiftCashSchema = z.object({ direction: z.enum(["IN", "OUT"]), amount: positiveMoney(), currencyCode: currency, description: requiredText("Reason", 255) });
export const closeShiftSchema = z.object({
    countedKhr: money("Counted riel"),
    countedUsd: money("Counted dollars").default(0),
    notes: optionalText(255),
    /** Post over/short to the drawer accounts so their balances match the count (default). */
    postDifference: z.boolean().default(true),
});
//# sourceMappingURL=shifts.schema.js.map