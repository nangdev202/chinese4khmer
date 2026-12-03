import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import type { z } from "zod";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { dateRangeQuery, idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { customerStatement } from "../statements/statements.service.js";
import { getOnlineAccess, setOnlineAccess } from "../shop/shop-accounts.service.js";
import { onlineAccessSchema, type OnlineAccessInput } from "../shop/shop.schema.js";
import { collectSchema, customerListSchema, customerSchema, type CollectInput, type CustomerInput, type CustomerListQuery } from "./customers.schema.js";
import * as customers from "./customers.service.js";

export const customersRouter = Router();
customersRouter.use(requirePermission(PERMISSIONS.CUSTOMERS_VIEW, PERMISSIONS.CUSTOMERS_MANAGE, PERMISSIONS.SALES_CREATE));
const canManage = requirePermission(PERMISSIONS.CUSTOMERS_MANAGE);

customersRouter.get("/", validate({ query: customerListSchema }), asyncHandler(async (request, response) => {
  response.json(await customers.listCustomers(queryOf<CustomerListQuery>(request)));
}));
customersRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await customers.getCustomer(idParam(request)) });
}));
customersRouter.post("/", canManage, validate({ body: customerSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await customers.createCustomer(bodyOf<CustomerInput>(request)) });
}));
customersRouter.patch("/:id", canManage, validate({ params: idParams, body: customerSchema.partial() }), asyncHandler(async (request, response) => {
  response.json({ data: await customers.updateCustomer(idParam(request), bodyOf<Partial<CustomerInput>>(request), actorOf(request)) });
}));
customersRouter.delete("/:id", canManage, validate({ params: idParams }), asyncHandler(async (request, response) => {
  await customers.deleteCustomer(idParam(request));
  response.status(204).end();
}));
customersRouter.post("/:id/payments", requirePermission(PERMISSIONS.CUSTOMERS_COLLECT), validate({ params: idParams, body: collectSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await customers.collectPayment(idParam(request), bodyOf<CollectInput>(request), actorOf(request)) });
}));
/** Account statement with a running balance. Defaults to the last 90 days. */
customersRouter.get("/:id/statement", validate({ params: idParams, query: dateRangeQuery }), asyncHandler(async (request, response) => {
  response.json({ data: await customerStatement(idParam(request), queryOf<z.infer<typeof dateRangeQuery>>(request)) });
}));

/** The customer's online shop sign-in: see it, create it, reset the password, switch it off. */
const canManageAccess = requirePermission(PERMISSIONS.CUSTOMERS_MANAGE, PERMISSIONS.ONLINE_ORDERS_MANAGE);
customersRouter.get("/:id/online-access", canManageAccess, validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await getOnlineAccess(idParam(request)) });
}));
customersRouter.put("/:id/online-access", canManageAccess, validate({ params: idParams, body: onlineAccessSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await setOnlineAccess(idParam(request), bodyOf<OnlineAccessInput>(request), actorOf(request)) });
}));
