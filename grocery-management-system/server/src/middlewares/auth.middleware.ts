import { AUTH_COOKIE, type Permission } from "@grocery/shared";
import type { RequestHandler } from "express";
import { prisma } from "../config/database.js";
import { asyncHandler } from "../lib/async-handler.js";
import { hashToken, toAuthUser, userWithRoles } from "../lib/auth.js";
import { HttpError } from "../lib/http-error.js";

const TOUCH_INTERVAL_MS = 5 * 60_000;

/**
 * Looks up the session by token hash and loads the user and roles fresh on every request, so
 * revoking a session, deactivating a user or editing a role takes effect immediately.
 */
export const requireAuthentication: RequestHandler = asyncHandler(async (request, _response, next) => {
  const token = request.cookies?.[AUTH_COOKIE] as string | undefined;
  if (!token) throw HttpError.unauthorized();

  const session = await prisma.userSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: userWithRoles } },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.user.isActive) {
    throw HttpError.unauthorized("Your session has ended. Please sign in again.");
  }

  if (!session.lastUsedAt || Date.now() - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
    await prisma.userSession.update({ where: { id: session.id }, data: { lastUsedAt: new Date() } });
  }

  request.user = toAuthUser(session.user);
  request.sessionTokenHash = session.tokenHash;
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

export const hasPermission = (request: Express.Request, permission: Permission) => request.user?.permissions.includes(permission) ?? false;

/** The authenticated user's id as a BIGINT; use inside handlers behind requireAuthentication. */
export function currentUserId(request: Express.Request) {
  if (!request.user) throw HttpError.unauthorized();
  return BigInt(request.user.id);
}

export function currentUser(request: Express.Request) {
  if (!request.user) throw HttpError.unauthorized();
  return request.user;
}
