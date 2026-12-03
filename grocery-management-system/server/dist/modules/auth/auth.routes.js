import { AUTH_COOKIE } from "@grocery/shared";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { prisma } from "../../config/database.js";
import { env } from "../../config/env.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { revokeSessions, sessionCookieOptions } from "../../lib/auth.js";
import { HttpError } from "../../lib/http-error.js";
import { bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { currentUser, currentUserId, requireAuthentication } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validation.middleware.js";
import { changePasswordSchema, loginSchema, profileSchema } from "./auth.schema.js";
import * as auth from "./auth.service.js";
export const authRouter = Router();
// Slow down password guessing: 10 failed attempts per 15 minutes per IP.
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
authRouter.post("/login", loginLimiter, validate({ body: loginSchema }), asyncHandler(async (request, response) => {
    const { user, token } = await auth.login(bodyOf(request), { ipAddress: request.ip ?? null, userAgent: request.get("user-agent") ?? null });
    response.cookie(AUTH_COOKIE, token, sessionCookieOptions());
    response.json({ data: user });
}));
authRouter.post("/logout", asyncHandler(async (request, response) => {
    await auth.logout(request.cookies?.[AUTH_COOKIE]);
    const { maxAge: _maxAge, ...options } = sessionCookieOptions();
    response.clearCookie(AUTH_COOKIE, options);
    response.status(204).end();
}));
/** Current session, or `data: null` when signed out (not a 401, so first page loads stay quiet). */
authRouter.get("/me", (request, response, next) => {
    if (!request.cookies?.[AUTH_COOKIE]) {
        response.json({ data: null });
        return;
    }
    requireAuthentication(request, response, (error) => {
        if (error) {
            // A database outage is a real error; an expired or revoked session just means "signed out".
            if (error instanceof HttpError && error.status === 401)
                response.json({ data: null });
            else
                next(error);
            return;
        }
        response.json({ data: currentUser(request) });
    });
});
authRouter.post("/change-password", requireAuthentication, validate({ body: changePasswordSchema }), asyncHandler(async (request, response) => {
    await auth.changePassword(currentUserId(request), bodyOf(request), request.sessionTokenHash, request.ip ?? null);
    response.status(204).end();
}));
/** Signs out all other devices. */
authRouter.post("/logout-others", requireAuthentication, asyncHandler(async (request, response) => {
    const result = await revokeSessions(prisma, currentUserId(request), request.sessionTokenHash);
    response.json({ data: { revoked: result.count } });
}));
/** Where you are signed in. */
authRouter.get("/sessions", requireAuthentication, asyncHandler(async (request, response) => {
    response.json({ data: await auth.openSessions(currentUserId(request), request.sessionTokenHash) });
}));
/** Signs out one of your sessions (e.g. a lost phone). */
authRouter.delete("/sessions/:id", requireAuthentication, validate({ params: idParams }), asyncHandler(async (request, response) => {
    await auth.revokeOwnSession(currentUserId(request), idParam(request));
    response.status(204).end();
}));
/** Your own profile (name, email, phone). */
authRouter.get("/profile", requireAuthentication, asyncHandler(async (request, response) => {
    response.json({ data: await auth.getProfile(currentUserId(request)) });
}));
authRouter.patch("/profile", requireAuthentication, validate({ body: profileSchema }), asyncHandler(async (request, response) => {
    response.json({ data: await auth.updateProfile(currentUserId(request), bodyOf(request), request.ip ?? null) });
}));
//# sourceMappingURL=auth.routes.js.map