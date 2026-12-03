import { SHOP_COOKIE } from "@grocery/shared";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { z } from "zod";
import { env } from "../../config/env.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { bodyOf, idParam } from "../../lib/http.js";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { dateRangeQuery, idParams } from "../../lib/validators.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import * as accounts from "./shop-accounts.service.js";
import { attachShopCustomer, requireShopCustomer, shopAccountOf, shopCookieOptions } from "./shop-auth.js";
import {
  cartSchema,
  customerCancelSchema,
  orderSchema,
  profileSchema,
  registerSchema,
  shopLoginSchema,
  shopOrderListSchema,
  shopPasswordSchema,
  shopProductListSchema,
  type CartInput,
  type CustomerCancelInput,
  type OrderInput,
  type RegisterInput,
  type ShopLoginInput,
  type ShopOrderListQuery,
  type ShopPasswordInput,
  type ShopProductListQuery,
  type ShopProfileInput,
} from "./shop.schema.js";
import * as shop from "./shop.service.js";

/**
 * The public online shop. Guests can browse; ordering and the account pages need a shopper sign-in
 * (a separate cookie from staff sessions, so the two never mix).
 */
export const shopRouter = Router();
shopRouter.use(attachShopCustomer);

const limiter = (limit: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
    handler: (_request, response) => {
      response.status(429).json({ error: { code: "TOO_MANY_ATTEMPTS", message: "Too many attempts. Try again in a few minutes." } });
    },
  });
const signInLimiter = limiter(10);
const signUpLimiter = limiter(5);
const client = (request: Parameters<typeof shopAccountOf>[0]) => ({ ipAddress: request.ip ?? null, userAgent: request.get("user-agent") ?? null });
const customerIdOf = (request: Parameters<typeof shopAccountOf>[0]) => request.shopAccount?.customerId;

// Store and catalog (guests welcome)
shopRouter.get("/info", asyncHandler(async (request, response) => {
  response.json({ data: await shop.shopInfo(customerIdOf(request)) });
}));
shopRouter.get("/categories", asyncHandler(async (_request, response) => {
  response.json({ data: await shop.listCategories() });
}));
shopRouter.get("/products", validate({ query: shopProductListSchema }), asyncHandler(async (request, response) => {
  response.json(await shop.listProducts(queryOf<ShopProductListQuery>(request), customerIdOf(request)));
}));
shopRouter.get("/products/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await shop.getProduct(idParam(request), customerIdOf(request)) });
}));
shopRouter.post("/cart/quote", validate({ body: cartSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await shop.quoteCart(bodyOf<CartInput>(request), customerIdOf(request)) });
}));

// Shopper sign-in
shopRouter.post("/auth/register", signUpLimiter, validate({ body: registerSchema }), asyncHandler(async (request, response) => {
  await shop.assertShopOpen();
  const { customer, token } = await accounts.register(bodyOf<RegisterInput>(request), client(request));
  response.cookie(SHOP_COOKIE, token, shopCookieOptions());
  response.status(201).json({ data: customer });
}));
shopRouter.post("/auth/login", signInLimiter, validate({ body: shopLoginSchema }), asyncHandler(async (request, response) => {
  const { customer, token } = await accounts.login(bodyOf<ShopLoginInput>(request), client(request));
  response.cookie(SHOP_COOKIE, token, shopCookieOptions());
  response.json({ data: customer });
}));
shopRouter.post("/auth/logout", asyncHandler(async (request, response) => {
  await accounts.logout(request.cookies?.[SHOP_COOKIE] as string | undefined);
  const { maxAge: _maxAge, ...options } = shopCookieOptions();
  response.clearCookie(SHOP_COOKIE, options);
  response.status(204).end();
}));
/** The signed-in shopper, or `data: null` for guests (never a 401). */
shopRouter.get("/auth/me", asyncHandler(async (request, response) => {
  response.json({ data: request.shopAccount ? await accounts.shopCustomer(request.shopAccount.customerId) : null });
}));

// Everything below needs a signed-in shopper.
shopRouter.use(["/account", "/orders"], requireShopCustomer);

shopRouter.get("/account", asyncHandler(async (request, response) => {
  response.json({ data: await accounts.shopCustomer(shopAccountOf(request).customerId) });
}));
shopRouter.patch("/account", validate({ body: profileSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await accounts.updateProfile(shopAccountOf(request).customerId, bodyOf<ShopProfileInput>(request)) });
}));
shopRouter.post("/account/password", validate({ body: shopPasswordSchema }), asyncHandler(async (request, response) => {
  const account = shopAccountOf(request);
  await accounts.changePassword(account.accountId, bodyOf<ShopPasswordInput>(request), account.tokenHash);
  response.status(204).end();
}));
shopRouter.get("/account/purchases", validate({ query: paginationQuerySchema }), asyncHandler(async (request, response) => {
  response.json(await shop.myPurchases(shopAccountOf(request).customerId, queryOf<z.infer<typeof paginationQuerySchema>>(request)));
}));
shopRouter.get("/account/purchases/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await shop.myPurchase(shopAccountOf(request).customerId, idParam(request)) });
}));
shopRouter.get("/account/statement", validate({ query: dateRangeQuery }), asyncHandler(async (request, response) => {
  response.json({ data: await shop.myStatement(shopAccountOf(request).customerId, queryOf<z.infer<typeof dateRangeQuery>>(request)) });
}));

shopRouter.post("/orders", validate({ body: orderSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await shop.placeOrder(bodyOf<OrderInput>(request), shopAccountOf(request).customerId) });
}));
shopRouter.get("/orders", validate({ query: shopOrderListSchema }), asyncHandler(async (request, response) => {
  response.json(await shop.listMyOrders(shopAccountOf(request).customerId, queryOf<ShopOrderListQuery>(request)));
}));
shopRouter.get("/orders/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await shop.getMyOrder(shopAccountOf(request).customerId, idParam(request)) });
}));
shopRouter.post("/orders/:id/cancel", validate({ params: idParams, body: customerCancelSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await shop.cancelMyOrder(shopAccountOf(request).customerId, idParam(request), bodyOf<CustomerCancelInput>(request)) });
}));
