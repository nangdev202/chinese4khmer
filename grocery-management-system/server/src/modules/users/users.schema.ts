import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { id, optionalEmail, optionalText, requiredText, searchText } from "../../lib/validators.js";
import { passwordSchema } from "../auth/auth.schema.js";

export const userListSchema = paginationQuerySchema.extend({ search: searchText });
export type UserListQuery = z.infer<typeof userListSchema>;

export const userSchema = z.object({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,60}$/, "Username: 3-60 letters, digits, dots, dashes or underscores"),
  fullName: requiredText("Full name", 150),
  email: optionalEmail,
  phone: optionalText(30),
  password: passwordSchema.optional(),
  roleIds: z.array(id("role")).min(1, "Give the user at least one role"),
  isActive: z.boolean().optional(),
});
export type UserInput = z.infer<typeof userSchema>;

export const createUserSchema = userSchema.extend({ password: passwordSchema });
export type CreateUserInput = z.infer<typeof createUserSchema>;
