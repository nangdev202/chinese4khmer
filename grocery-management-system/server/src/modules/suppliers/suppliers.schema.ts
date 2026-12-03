import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { booleanQuery, money, optionalEmail, optionalText, requiredText, searchText } from "../../lib/validators.js";

export const supplierListSchema = paginationQuerySchema.extend({ search: searchText, active: booleanQuery });
export type SupplierListQuery = z.infer<typeof supplierListSchema>;

export const supplierSchema = z.object({
  code: z.string().trim().toUpperCase().max(40).optional(),
  name: requiredText("Name", 150),
  contactPerson: optionalText(120),
  phone: optionalText(30),
  email: optionalEmail,
  address: optionalText(500),
  openingBalanceKhr: money("Opening balance").default(0),
  isActive: z.boolean().optional(),
});
export type SupplierInput = z.infer<typeof supplierSchema>;
