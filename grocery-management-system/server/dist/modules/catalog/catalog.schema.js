import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { optionalId, optionalText, requiredText, searchText } from "../../lib/validators.js";
export const statusQuery = z.enum(["active", "inactive", "all"]).default("all");
export const categoryListSchema = paginationQuerySchema.extend({ search: searchText, status: statusQuery });
export const categorySchema = z.object({
    name: requiredText("Name", 120),
    description: optionalText(255),
    parentId: optionalId("parent category"),
    isActive: z.boolean().optional(),
});
export const brandSchema = z.object({ name: requiredText("Name", 120), isActive: z.boolean().optional() });
export const unitSchema = z.object({ name: requiredText("Name", 60), symbol: requiredText("Symbol", 20), allowsDecimal: z.boolean().optional() });
//# sourceMappingURL=catalog.schema.js.map