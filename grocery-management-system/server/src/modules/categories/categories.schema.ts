import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";

const trimmedOptionalText = z
  .string()
  .trim()
  .max(500)
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .optional();

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  description: trimmedOptionalText,
  isActive: z.boolean().optional(),
});

export const updateCategorySchema = createCategorySchema.partial().refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one field to update",
});

export const listCategoriesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(80).optional(),
  status: z.enum(["active", "inactive", "all"]).default("all"),
});

export const categoryIdParamsSchema = z.object({
  id: z.string().min(1),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
