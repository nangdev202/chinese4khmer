import { AUTH_COOKIE, type AuthUser, type Permission } from "@grocery/shared";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { env } from "../../config/env.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { hashPassword, sessionCookieOptions, signSessionToken, verifyPassword } from "../../lib/auth.js";
import { HttpError } from "../../lib/http-error.js";
import { currentUser, requireAuthentication } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validation.middleware.js";

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, "Email is required"),
  password: z.string().min(1, "Password is required"),
});

export const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(128);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: passwordSchema,
});

// Slow down password guessing: 10 attempts per 15 minutes per IP.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: () => env.NODE_ENV === "test",
  handler: (_request, response) => {
    response.status(429).json({ error: { code: "TOO_MANY_ATTEMPTS", message: "Too many sign-in attempts. Try again in a few minutes." } });
  },
});

authRouter.post(
  "/login",
  loginLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (request, response) => {
    const { email, password } = request.body as z.infer<typeof loginSchema>;
    const user = await prisma.user.findUnique({ where: { email }, include: { role: true } });

    // Same error for unknown email and wrong password, so accounts cannot be enumerated.
    const valid = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !valid) throw HttpError.unauthorized("Incorrect email or password", "INVALID_CREDENTIALS");
    if (!user.isActive) throw HttpError.forbidden("This account has been deactivated", "ACCOUNT_DISABLED");

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

    const body: AuthUser = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role.name,
      permissions: user.role.permissions as Permission[],
    };
    response.cookie(AUTH_COOKIE, signSessionToken(user.id), sessionCookieOptions());
    response.json({ data: body });
  }),
);

authRouter.post("/logout", (_request, response) => {
  const { maxAge: _maxAge, ...options } = sessionCookieOptions();
  response.clearCookie(AUTH_COOKIE, options);
  response.status(204).end();
});

authRouter.get("/me", requireAuthentication, (request, response) => {
  response.json({ data: currentUser(request) });
});

authRouter.post(
  "/change-password",
  requireAuthentication,
  validate({ body: changePasswordSchema }),
  asyncHandler(async (request, response) => {
    const { currentPassword, newPassword } = request.body as z.infer<typeof changePasswordSchema>;
    const user = await prisma.user.findUniqueOrThrow({ where: { id: currentUser(request).id } });
    if (!(await verifyPassword(currentPassword, user.passwordHash))) {
      throw HttpError.badRequest("Current password is incorrect", "INVALID_PASSWORD");
    }
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(newPassword) } });
    response.status(204).end();
  }),
);
