import { ALL_PERMISSIONS, type Permission } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { optionalText, requiredText, searchText } from "../../lib/validators.js";

export const roleSchema = z.object({
  name: requiredText("Name", 60),
  description: optionalText(255),
  permissions: z.array(z.enum(ALL_PERMISSIONS as [Permission, ...Permission[]])).min(1, "Pick at least one permission"),
});
export type RoleInput = z.infer<typeof roleSchema>;

export const auditListSchema = paginationQuerySchema.extend({ entityType: searchText, action: searchText });
export type AuditListQuery = z.infer<typeof auditListSchema>;
