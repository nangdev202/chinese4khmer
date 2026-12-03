import { randomBytes } from "node:crypto";
import { SHOP_COOKIE } from "@grocery/shared";
import type { CookieOptions, Request, RequestHandler } from "express";
import { prisma } from "../../config/database.js";
import { env } from "../../config/env.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { hashToken } from "../../lib/auth.js";
import { HttpError } from "../../lib/http-error.js";

/** Shoppers stay signed in for 30 days (staff sessions are much shorter). */
const SHOP_SESSION_DAYS = 30;
const TOUCH_INTERVAL_MS = 5 * 60_000;

export function shopCookieOptions(): CookieOptions {
  return { httpOnly: true, sameSite: "lax", secure: env.NODE_ENV === "production", path: "/", maxAge: SHOP_SESSION_DAYS * 86_400_000 };
}

export async function createShopSession(accountId: bigint, meta: { ipAddress?: string | null; userAgent?: string | null }) {
  const token = randomBytes(32).toString("base64url");
  await prisma.customerSession.create({
    data: {
      accountId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + SHOP_SESSION_DAYS * 86_400_000),
      ipAddress: meta.ipAddress?.slice(0, 45) ?? null,
      userAgent: meta.userAgent?.slice(0, 255) ?? null,
    },
  });
  return token;
}

/**
 * Attaches the signed-in shopper when the shop cookie is valid; otherwise carries on as a guest.
 * The account and its customer must both be active, so turning off online access signs them out.
 */
export const attachShopCustomer: RequestHandler = asyncHandler(async (request, _response, next) => {
  const token = request.cookies?.[SHOP_COOKIE] as string | undefined;
  if (token) {
    const session = await prisma.customerSession.findUnique({ where: { tokenHash: hashToken(token) }, include: { account: { include: { customer: { select: { isActive: true } } } } } });
    if (session && !session.revokedAt && session.expiresAt > new Date() && session.account.isActive && session.account.customer.isActive) {
      request.shopAccount = { accountId: session.accountId, customerId: session.account.customerId, tokenHash: session.tokenHash };
      if (!session.lastUsedAt || Date.now() - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
        await prisma.customerSession.update({ where: { id: session.id }, data: { lastUsedAt: new Date() } });
      }
    }
  }
  next();
});

export const requireShopCustomer: RequestHandler = (request, _response, next) => {
  next(request.shopAccount ? undefined : HttpError.unauthorized("Sign in to your shop account first."));
};

export function shopAccountOf(request: Request) {
  if (!request.shopAccount) throw HttpError.unauthorized("Sign in to your shop account first.");
  return request.shopAccount;
}
