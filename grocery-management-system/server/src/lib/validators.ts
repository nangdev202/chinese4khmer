import { CURRENCIES } from "@grocery/shared";
import { z } from "zod";

/** Trimmed optional text; empty strings become null so they clear the column. */
export const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

export const requiredText = (label: string, max = 120) => z.string().trim().min(1, `${label} is required`).max(max);

export const optionalEmail = z
  .union([z.literal(""), z.email("Enter a valid email address").max(150)])
  .transform((value) => (value === "" ? null : value.toLowerCase()))
  .nullable()
  .optional();

/** A BIGINT id sent as a string (or number); parsed to bigint. */
export const id = (label = "id") =>
  z
    .union([z.string(), z.number()])
    .transform(String)
    .pipe(z.string().regex(/^[1-9]\d{0,19}$/, `Invalid ${label}`))
    .transform((value) => BigInt(value));

export const optionalId = (label = "id") =>
  z
    .union([z.literal(""), z.null(), id(label)])
    .transform((value) => (value === "" || value === null ? null : value))
    .optional();

export const idParams = z.object({ id: id() });

export const currency = z.enum(CURRENCIES, { error: "Currency must be KHR or USD" });

export const money = (label = "Amount") =>
  z.coerce.number({ error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(999_999_999_999).multipleOf(0.0001, `${label} can have at most 4 decimals`);

export const positiveMoney = (label = "Amount") => money(label).refine((value) => value > 0, `${label} must be greater than 0`);

export const quantity = (label = "Quantity") =>
  z.coerce.number({ error: `${label} must be a number` }).positive(`${label} must be greater than 0`).max(99_999_999).multipleOf(0.001, `${label} can have at most 3 decimals`);

export const rate = z.coerce.number({ error: "Exchange rate must be a number" }).positive("Exchange rate must be greater than 0").max(1_000_000);

export const day = z.iso.date("Use a date like 2026-12-31");

export const searchText = z.string().trim().max(120).optional();

export const booleanQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

/** `from`/`to` as YYYY-MM-DD (inclusive), resolved later in the store's time zone. */
export const dateRangeQuery = z
  .object({ from: day.optional(), to: day.optional() })
  .refine((range) => !range.from || !range.to || range.from <= range.to, { message: "`from` must be on or before `to`", path: ["from"] });

export type DateRangeQuery = z.infer<typeof dateRangeQuery>;
