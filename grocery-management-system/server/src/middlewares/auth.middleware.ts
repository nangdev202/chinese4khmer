import { AUTH_COOKIE, type Permission } from "@grocery/shared";
import type { RequestHandler } from "express";
import { prisma } from "../config/database.js";
import { asyncHandler } from "../lib/async-handler.js";
import { verifySessionToken } from "../lib/auth.js";
import { HttpError } from "../lib/http-error.js";

/**
 * Verifies the session cookie and loads the user fresh from the database, so deactivating
 * a user or changing a role's permissions takes effect on the next request.
 */
export const requireAuthentication: RequestHandler = asyncHandler(async (request, _response, next) => {
  const token = request.cookies?.[AUTH_COOKIE] as string | undefined;
  const payload = token ? verifySessionToken(token) : null;
  if (!payload) throw HttpError.unauthorized();

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: { role: { select: { name: true, permissions: true } } },
  });
  if (!user || !user.isActive) throw HttpError.unauthorized("Your session has ended. Please sign in again.");

  request.user = {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role.name,
    permissions: user.role.permissions as Permission[],
  };
  next();
});

/** Allows the request when the user has at least one of the given permissions. */
export function requirePermission(...permissions: Permission[]): RequestHandler {
  return (request, _response, next) => {
    const granted = request.user?.permissions ?? [];
    if (!permissions.some((permission) => granted.includes(permission))) {
      next(HttpError.forbidden());
      return;
    }
    next();
  };
}

/** Returns the authenticated user or throws; use inside handlers behind requireAuthentication. */
export function currentUser(request: Express.Request) {
  if (!request.user) throw HttpError.unauthorized();
  return request.user;
}
