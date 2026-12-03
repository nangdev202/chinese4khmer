import { z } from "zod";

export const loginSchema = z.object({
  login: z.string().trim().toLowerCase().min(1, "Enter your username or email").max(150),
  password: z.string().min(1, "Password is required").max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(128);

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: passwordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

const optionalText = (max: number) => z.string().trim().max(max).transform((v) => v || null).nullish();
export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(150),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(150).or(z.literal("")).transform((v) => v || null).nullish(),
  phone: optionalText(30),
});
export type ProfileInput = z.infer<typeof profileSchema>;
