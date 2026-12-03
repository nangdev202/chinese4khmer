import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { optionalId, optionalText, requiredText, searchText } from "../../lib/validators.js";

export const statusQuery = z.enum(["active", "inactive", "all"]).default("all");

export const categoryListSchema = paginationQuerySchema.extend({ search: searchText, status: statusQuery });
export type CategoryListQuery = z.infer<typeof categoryListSchema>;

export const categorySchema = z.object({
  name: requiredText("Name", 120),
  description: optionalText(255),
  parentId: optionalId("parent category"),
  isActive: z.boolean().optional(),
});
export type CategoryInput = z.infer<typeof categorySchema>;

export const brandSchema = z.object({ name: requiredText("Name", 120), isActive: z.boolean().optional() });
export type BrandInput = z.infer<typeof brandSchema>;

export const unitSchema = z.object({ name: requiredText("Name", 60), symbol: requiredText("Symbol", 20), allowsDecimal: z.boolean().optional() });
export type UnitInput = z.infer<typeof unitSchema>;
