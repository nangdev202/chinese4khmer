import { CASH_ACCOUNT_TYPES } from "@grocery/shared";
import { z } from "zod";
import { booleanQuery, optionalEmail, rate, requiredText } from "../../lib/validators.js";

const timeZone = z
  .string()
  .trim()
  .refine((zone) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone");

export const settingsSchema = z.object({
  storeName: requiredText("Store name", 150),
  storeCode: requiredText("Store code", 30),
  phone: z.string().trim().max(30),
  email: optionalEmail.transform((value) => value ?? ""),
  address: z.string().trim().max(500),
  timezone: timeZone,
  receiptFooter: z.string().trim().max(300),
  defaultTaxRate: z.coerce.number().min(0).max(0.99),
  khrRounding: z.coerce.number().int().refine((value) => [1, 50, 100, 500, 1000].includes(value), "Rounding must be 1, 50, 100, 500 or 1000 riel"),
  expiryWarningDays: z.coerce.number().int().min(1).max(365),
  lowStockAlerts: z.boolean(),
  showUsdOnReceipt: z.boolean(),
  allowCreditSales: z.boolean(),
  // Optional so older clients that don't send it keep the stored value.
  requireOpenShift: z.boolean().optional(),
  onlineShopEnabled: z.boolean().optional(),
  onlinePickup: z.boolean().optional(),
  onlineDelivery: z.boolean().optional(),
  onlineMinOrderKhr: z.coerce.number().min(0).max(1_000_000_000).optional(),
  onlineAllowAccount: z.boolean().optional(),
  onlineShowStockQuantity: z.boolean().optional(),
  onlineNotice: z.string().trim().max(500).optional(),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

export const rateSchema = z.object({
  from: z.literal("USD").default("USD"),
  rate,
  effectiveAt: z.iso.datetime({ offset: true }).optional(),
  source: z.string().trim().max(80).optional(),
});
export type RateInput = z.infer<typeof rateSchema>;

export const methodSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,40}$/, "Code: 2-40 letters, digits or _"),
  name: requiredText("Name", 80),
  accountType: z.enum(CASH_ACCOUNT_TYPES),
  isActive: z.boolean().default(true),
});
export type MethodInput = z.infer<typeof methodSchema>;

export const accountSchema = z.object({
  name: requiredText("Name", 100),
  type: z.enum(CASH_ACCOUNT_TYPES),
  currencyCode: z.enum(["KHR", "USD"]),
  isActive: z.boolean().default(true),
});
export type AccountInput = z.infer<typeof accountSchema>;

/** Currency and type are fixed once money has moved through an account. */
export const accountUpdateSchema = accountSchema.pick({ name: true, isActive: true }).partial();
export type AccountUpdateInput = z.infer<typeof accountUpdateSchema>;

export const accountListSchema = z.object({ all: booleanQuery });
