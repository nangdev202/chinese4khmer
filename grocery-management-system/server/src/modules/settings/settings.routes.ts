import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import {
  accountListSchema,
  accountSchema,
  accountUpdateSchema,
  methodSchema,
  rateSchema,
  settingsSchema,
  type AccountInput,
  type AccountUpdateInput,
  type MethodInput,
  type RateInput,
  type SettingsInput,
} from "./settings.schema.js";
import * as settings from "./settings.service.js";

/** Everyone signed in can read settings (the POS and receipts need them); changing them needs permission. */
export const settingsRouter = Router();
const canManage = requirePermission(PERMISSIONS.SETTINGS_MANAGE);
const canManageAccounts = requirePermission(PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.FINANCE_MANAGE);

settingsRouter.get("/", asyncHandler(async (_request, response) => {
  response.json({ data: await settings.getStoreSettings() });
}));
settingsRouter.put("/", canManage, validate({ body: settingsSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await settings.updateStoreSettings(bodyOf<SettingsInput>(request), actorOf(request)) });
}));

settingsRouter.get("/currencies", asyncHandler(async (_request, response) => {
  response.json({ data: await settings.listCurrencies() });
}));
settingsRouter.get("/exchange-rates", asyncHandler(async (_request, response) => {
  response.json({ data: await settings.listExchangeRates() });
}));
settingsRouter.post("/exchange-rates", canManage, validate({ body: rateSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await settings.addExchangeRate(bodyOf<RateInput>(request), actorOf(request)) });
}));

settingsRouter.get("/payment-methods", asyncHandler(async (_request, response) => {
  response.json({ data: await settings.listPaymentMethods() });
}));
settingsRouter.post("/payment-methods", canManage, validate({ body: methodSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await settings.createPaymentMethod(bodyOf<MethodInput>(request)) });
}));
settingsRouter.patch("/payment-methods/:id", canManage, validate({ params: idParams, body: methodSchema.partial() }), asyncHandler(async (request, response) => {
  response.json({ data: await settings.updatePaymentMethod(idParam(request), bodyOf<Partial<MethodInput>>(request)) });
}));

settingsRouter.get("/cash-accounts", validate({ query: accountListSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await settings.cashAccountsWithBalances(queryOf<{ all?: boolean }>(request).all ?? false) });
}));
settingsRouter.post("/cash-accounts", canManageAccounts, validate({ body: accountSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await settings.createCashAccount(bodyOf<AccountInput>(request)) });
}));
settingsRouter.patch("/cash-accounts/:id", canManageAccounts, validate({ params: idParams, body: accountUpdateSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await settings.updateCashAccount(idParam(request), bodyOf<AccountUpdateInput>(request)) });
}));

settingsRouter.get("/warehouses", asyncHandler(async (_request, response) => {
  response.json({ data: await settings.listWarehouses() });
}));
