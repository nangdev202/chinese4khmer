import { ADJUSTMENT_REASONS, MOVEMENT_TYPES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { dateRangeQuery, day, id, money, optionalId, optionalText, searchText } from "../../lib/validators.js";

export const batchListSchema = paginationQuerySchema.extend({
  productId: optionalId("product"),
  search: searchText,
  /** in_stock: has stock; expiring: expires within the warning window; expired: past expiry with stock left. */
  view: z.enum(["in_stock", "expiring", "expired", "quarantined", "all"]).default("in_stock"),
});
export type BatchListQuery = z.infer<typeof batchListSchema>;

export const batchUpdateSchema = z
  .object({
    /** QUARANTINED holds a batch back from sale (recall, suspected damage); ACTIVE releases it. */
    status: z.enum(["ACTIVE", "QUARANTINED"]).optional(),
    batchNo: optionalText(80),
    expiryDate: day.nullable().optional(),
    reason: z.string().trim().min(3, "Give a reason").max(255),
  })
  .refine((input) => input.status !== undefined || input.batchNo !== undefined || input.expiryDate !== undefined, { message: "Nothing to change", path: ["status"] });
export type BatchUpdateInput = z.infer<typeof batchUpdateSchema>;

export const movementListSchema = paginationQuerySchema.extend({ productId: optionalId("product"), type: z.enum(MOVEMENT_TYPES).optional(), search: searchText }).and(dateRangeQuery);
export type MovementListQuery = z.infer<typeof movementListSchema>;

export const adjustmentListSchema = paginationQuerySchema.extend({ reason: z.enum(ADJUSTMENT_REASONS).optional() });
export type AdjustmentListQuery = z.infer<typeof adjustmentListSchema>;

export const adjustmentSchema = z.object({
  reason: z.enum(ADJUSTMENT_REASONS),
  notes: optionalText(1000),
  items: z
    .array(
      z.object({
        productId: id("product"),
        quantity: z.coerce.number().refine((value) => value !== 0, "Quantity cannot be 0").refine((value) => Math.abs(value) <= 99_999_999, "Quantity is too large"),
        batchId: optionalId("batch"),
        unitCostKhr: money("Unit cost").optional(),
        expiryDate: day.nullable().optional(),
        notes: optionalText(255),
      }),
    )
    .min(1, "Add at least one item")
    .max(200),
});
export type AdjustmentInput = z.infer<typeof adjustmentSchema>;
