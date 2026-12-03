import { DEFAULT_STORE_SETTINGS, PERMISSIONS, type StoreSettings } from "@grocery/shared";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validation.middleware.js";

export const settingsRouter = Router();

const STORE_KEY = "store";

const settingsSchema = z.object({
  storeName: z.string().trim().min(1, "Store name is required").max(80),
  address: z.string().trim().max(300),
  phone: z.string().trim().max(40),
  email: z.union([z.literal(""), z.email("Enter a valid email address")]),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a 3-letter ISO currency code, e.g. USD"),
  locale: z
    .string()
    .trim()
    .refine((value) => Intl.NumberFormat.supportedLocalesOf(value).length > 0, "Unsupported locale, e.g. en-US"),
  receiptFooter: z.string().trim().max(300),
  lowStockAlerts: z.boolean(),
});

export async function getStoreSettings(): Promise<StoreSettings> {
  const row = await prisma.setting.findUnique({ where: { key: STORE_KEY } });
  return { ...DEFAULT_STORE_SETTINGS, ...((row?.value as Partial<StoreSettings> | undefined) ?? {}) };
}

// Any signed-in user can read store settings (needed for currency and receipts).
settingsRouter.get(
  "/",
  asyncHandler(async (_request, response) => {
    response.json({ data: await getStoreSettings() });
  }),
);

settingsRouter.put(
  "/",
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validate({ body: settingsSchema.partial() }),
  asyncHandler(async (request, response) => {
    const value = { ...(await getStoreSettings()), ...(request.body as Partial<StoreSettings>) };
    await prisma.setting.upsert({ where: { key: STORE_KEY }, create: { key: STORE_KEY, value }, update: { value } });
    response.json({ data: value });
  }),
);
