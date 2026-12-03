import { PRICE_TYPES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { booleanQuery, currency, day, id, money, optionalId, optionalText, requiredText, searchText } from "../../lib/validators.js";

export const productListSchema = paginationQuerySchema.extend({
  search: searchText,
  categoryId: optionalId("category"),
  brandId: optionalId("brand"),
  stock: z.enum(["all", "in_stock", "low_stock", "out_of_stock"]).default("all"),
  active: booleanQuery,
  trackExpiry: booleanQuery,
  sort: z.enum(["name", "sku", "stock", "updated"]).default("name"),
});
export type ProductListQuery = z.infer<typeof productListSchema>;

export const lookupParams = z.object({ code: z.string().trim().min(1).max(100) });

const barcode = z.string().trim().min(3, "Barcodes have at least 3 characters").max(100);

const productUnitSchema = z.object({
  unitId: id("unit"),
  conversionToBase: z.coerce.number().positive("Conversion must be greater than 0").max(1_000_000),
  canPurchase: z.boolean().default(true),
  canSell: z.boolean().default(true),
  barcodes: z.array(barcode).max(10).default([]),
  priceCurrency: currency.default("KHR"),
  retailPrice: money("Retail price").nullable().optional(),
  wholesalePrice: money("Wholesale price").nullable().optional(),
});
export type ProductUnitInput = z.infer<typeof productUnitSchema>;

export const productSchema = z.object({
  sku: z.string().trim().toUpperCase().min(1, "SKU is required").max(60),
  name: requiredText("Name", 180),
  description: optionalText(2000),
  categoryId: optionalId("category"),
  brandId: optionalId("brand"),
  baseUnitId: id("base unit"),
  taxRate: z.coerce.number().min(0).max(0.99).default(0),
  reorderLevel: z.coerce.number().min(0).max(99_999_999).default(0),
  trackExpiry: z.boolean().default(false),
  allowNegativeStock: z.boolean().default(false),
  isActive: z.boolean().default(true),
  units: z.array(productUnitSchema).min(1, "Add at least the base unit").max(10),
  openingStock: z
    .object({ quantity: z.coerce.number().positive().max(99_999_999), unitCostKhr: money("Unit cost"), batchNo: optionalText(80), expiryDate: day.nullable().optional() })
    .nullable()
    .optional(),
});
export type ProductInput = z.infer<typeof productSchema>;

export const productUpdateSchema = productSchema.omit({ openingStock: true }).partial();
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;

export const bulkPriceSchema = z
  .object({
    productIds: z.array(id("product")).max(1000).optional(),
    categoryId: optionalId("category"),
    priceType: z.enum(PRICE_TYPES),
    percent: z.coerce.number().min(-90, "Prices can drop by at most 90%").max(500).refine((value) => value !== 0, "Enter a percentage other than 0"),
    roundTo: z.coerce.number().int().refine((value) => [1, 50, 100, 500, 1000].includes(value), "Round to 1, 50, 100, 500 or 1000 riel").optional(),
    dryRun: z.boolean().default(false),
  })
  .refine((input) => (input.productIds && input.productIds.length > 0) || input.categoryId, { message: "Choose products or a category", path: ["productIds"] });
export type BulkPriceInput = z.infer<typeof bulkPriceSchema>;

/** One spreadsheet row; validated per row so a bad row doesn't block the rest. */
export const importRowSchema = z.object({
  sku: z.string().trim().toUpperCase().min(1, "SKU is required").max(60),
  name: requiredText("Name", 180),
  category: optionalText(100),
  brand: optionalText(100),
  unit: requiredText("Unit", 30),
  barcode: z.union([z.literal(""), barcode]).nullable().optional(),
  retailPrice: money("Retail price").nullable().optional(),
  wholesalePrice: money("Wholesale price").nullable().optional(),
  priceCurrency: currency.default("KHR"),
  taxRate: z.coerce.number().min(0).max(0.99).default(0),
  reorderLevel: z.coerce.number().min(0).max(99_999_999).default(0),
  trackExpiry: z.boolean().default(false),
  openingQuantity: z.coerce.number().min(0).max(99_999_999).nullable().optional(),
  unitCostKhr: money("Unit cost").nullable().optional(),
  expiryDate: z.union([z.literal(""), day]).nullable().optional(),
});
export type ImportRow = z.infer<typeof importRowSchema>;

export const importSchema = z.object({
  rows: z.array(z.unknown()).min(1, "No rows to import").max(1000, "Import at most 1,000 rows at a time"),
  /** Check every row without saving anything. */
  dryRun: z.boolean().default(false),
  /** Update name, category, brand, tax, reorder level and base-unit prices of SKUs that already exist. */
  updateExisting: z.boolean().default(false),
});
export type ImportInput = z.infer<typeof importSchema>;
