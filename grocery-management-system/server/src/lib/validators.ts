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
  .union([z.literal(""), z.email("Enter a valid email address").max(160)])
  .transform((value) => (value === "" ? null : value.toLowerCase()))
  .nullable()
  .optional();

export const money = (label = "Amount") =>
  z.coerce.number({ error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(9_999_999_999).multipleOf(0.01, `${label} can have at most 2 decimals`);

export const quantity = (label = "Quantity") =>
  z.coerce.number({ error: `${label} must be a number` }).positive(`${label} must be greater than 0`).max(99_999_999).multipleOf(0.001, `${label} can have at most 3 decimals`);

export const idParams = z.object({ id: z.string().min(1) });

export const searchText = z.string().trim().max(120).optional();

export const booleanQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

/** `from`/`to` as YYYY-MM-DD (inclusive). Defaults to the last 30 days. */
export const dateRangeQuery = z
  .object({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .transform(({ from, to }) => {
    const end = to ? new Date(`${to}T00:00:00`) : startOfDay(new Date());
    const start = from ? new Date(`${from}T00:00:00`) : addDays(end, -29);
    return { start, endExclusive: addDays(end, 1), from: formatDay(start), to: formatDay(end) };
  })
  .refine((range) => range.start < range.endExclusive, { message: "`from` must be on or before `to`", path: ["from"] });

export type DateRangeQuery = z.infer<typeof dateRangeQuery>;

export function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function addDays(date: Date, days: number) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function formatDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Every day in [start, endExclusive) as YYYY-MM-DD, for filling gaps in charts. */
export function eachDay(start: Date, endExclusive: Date) {
  const days: string[] = [];
  for (let day = startOfDay(start); day < endExclusive; day = addDays(day, 1)) days.push(formatDay(day));
  return days;
}
