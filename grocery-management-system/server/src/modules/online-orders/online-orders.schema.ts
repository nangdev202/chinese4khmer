import { ONLINE_FULFILMENTS, ONLINE_ORDER_STATUSES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { dateRangeQuery, optionalText, requiredText, searchText } from "../../lib/validators.js";
import { paymentSchema } from "../sales/sales.schema.js";

export const orderListSchema = paginationQuerySchema
  .extend({
    /** A status, or "open" for everything the store still has to act on. */
    status: z.union([z.enum(ONLINE_ORDER_STATUSES), z.literal("open")]).optional(),
    fulfilment: z.enum(ONLINE_FULFILMENTS).optional(),
    search: searchText,
  })
  .and(dateRangeQuery);
export type OrderListQuery = z.infer<typeof orderListSchema>;

export const orderStatusSchema = z.object({ status: z.enum(["CONFIRMED", "READY", "OUT_FOR_DELIVERY"]) });
export type OrderStatusInput = z.infer<typeof orderStatusSchema>;

export const cancelOrderSchema = z.object({ reason: requiredText("Reason", 255) });
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;

/** Completing rings the order up as a sale: payments taken now (none = on the customer's account). */
export const completeOrderSchema = z.object({ payments: z.array(paymentSchema).max(10).default([]), notes: optionalText(500) });
export type CompleteOrderInput = z.infer<typeof completeOrderSchema>;
