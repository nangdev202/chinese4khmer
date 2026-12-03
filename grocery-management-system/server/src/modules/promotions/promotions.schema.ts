import { PROMOTION_CUSTOMER_TYPES, PROMOTION_SCOPES, PROMOTION_TYPES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { dateRangeQuery, day, id, optionalText, requiredText, searchText } from "../../lib/validators.js";

const optionalNumber = (label: string, max = 1_000_000_000) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), z.coerce.number({ error: `${label} must be a number` }).min(0, `${label} can't be negative`).max(max).nullable()).optional();
const optionalCount = (label: string) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), z.coerce.number({ error: `${label} must be a number` }).int(`${label} must be a whole number`).min(1, `${label} must be at least 1`).max(10_000_000).nullable()).optional();
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 17:30")
  .or(z.literal(""))
  .transform((v) => v || null)
  .nullish();
const ids = (label: string) => z.array(id(label)).max(500).default([]);

export const promotionSchema = z
  .object({
    name: requiredText("Name", 150),
    description: optionalText(500),
    type: z.enum(PROMOTION_TYPES),
    scope: z.enum(PROMOTION_SCOPES).default("ALL"),
    value: z.coerce.number({ error: "Value must be a number" }).min(0).max(1_000_000_000),
    buyQuantity: optionalNumber("Buy quantity", 100_000),
    getQuantity: optionalNumber("Free quantity", 100_000),
    minQuantity: optionalNumber("Minimum quantity", 100_000),
    minSubtotalKhr: optionalNumber("Minimum spend"),
    maxDiscountKhr: optionalNumber("Maximum discount"),
    couponCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,40}$/, "Coupon codes are 3–40 letters, digits, - or _")
      .or(z.literal(""))
      .transform((v) => v || null)
      .nullish(),
    startDate: day.or(z.literal("")).transform((v) => v || null).nullish(),
    endDate: day.or(z.literal("")).transform((v) => v || null).nullish(),
    daysOfWeek: z.array(z.coerce.number().int().min(0).max(6)).max(7).default([]),
    startTime: time,
    endTime: time,
    appliesInStore: z.boolean().default(true),
    appliesOnline: z.boolean().default(true),
    customerType: z.enum(PROMOTION_CUSTOMER_TYPES).default("ALL"),
    usageLimit: optionalCount("Usage limit"),
    perCustomerLimit: optionalCount("Limit per customer"),
    stackable: z.boolean().default(false),
    priority: z.coerce.number().int().min(-100).max(100).default(0),
    isActive: z.boolean().default(true),
    productIds: ids("product"),
    categoryIds: ids("category"),
    brandIds: ids("brand"),
  })
  .superRefine((p, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    const percent = p.type === "PERCENT_OFF" || p.type === "ORDER_PERCENT";
    if (percent && (p.value <= 0 || p.value > 100)) issue("value", "Enter a percentage between 1 and 100");
    if (["AMOUNT_OFF", "ORDER_AMOUNT", "FIXED_PRICE"].includes(p.type) && p.value <= 0) issue("value", "Enter an amount in riel");
    if (p.type === "BUY_X_GET_Y") {
      if (!p.buyQuantity) issue("buyQuantity", "How many must the customer buy?");
      if (!p.getQuantity) issue("getQuantity", "How many do they get?");
      if (p.value > 100) issue("value", "The discount on the extra items is a percentage (100 = free)");
    }
    const itemType = !p.type.startsWith("ORDER_");
    if (itemType && p.scope === "PRODUCT" && p.productIds.length === 0) issue("productIds", "Choose at least one product");
    if (itemType && p.scope === "CATEGORY" && p.categoryIds.length === 0) issue("categoryIds", "Choose at least one category");
    if (itemType && p.scope === "BRAND" && p.brandIds.length === 0) issue("brandIds", "Choose at least one brand");
    if (p.startDate && p.endDate && p.endDate < p.startDate) issue("endDate", "The end date is before the start date");
    if (!p.appliesInStore && !p.appliesOnline) issue("appliesInStore", "Apply it in the store, online or both");
    if (p.startTime && p.endTime && p.startTime === p.endTime) issue("endTime", "Start and end times are the same");
  });
export type PromotionInput = z.infer<typeof promotionSchema>;

export const promotionListSchema = paginationQuerySchema.extend({
  search: searchText,
  status: z.enum(["ACTIVE", "SCHEDULED", "EXPIRED", "INACTIVE"]).optional(),
  type: z.enum(PROMOTION_TYPES).optional(),
});
export type PromotionListQuery = z.infer<typeof promotionListSchema>;

export const activeSchema = z.object({ isActive: z.boolean() });
export const reportSchema = dateRangeQuery;
export type PromotionReportQuery = z.infer<typeof reportSchema>;
