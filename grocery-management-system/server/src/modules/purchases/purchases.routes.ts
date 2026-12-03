import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import {
  purchaseListSchema,
  purchasePaymentSchema,
  purchaseReturnSchema,
  purchaseSchema,
  receiveSchema,
  type PurchaseInput,
  type PurchaseListQuery,
  type PurchasePaymentInput,
  type PurchaseReturnInput,
  type ReceiveInput,
} from "./purchases.schema.js";
import * as purchases from "./purchases.service.js";

export const purchasesRouter = Router();
purchasesRouter.use(requirePermission(PERMISSIONS.PURCHASES_VIEW, PERMISSIONS.PURCHASES_CREATE));
const canCreate = requirePermission(PERMISSIONS.PURCHASES_CREATE);
const canReceive = requirePermission(PERMISSIONS.PURCHASES_RECEIVE);

purchasesRouter.get("/", validate({ query: purchaseListSchema }), asyncHandler(async (request, response) => {
  response.json(await purchases.listPurchases(queryOf<PurchaseListQuery>(request)));
}));
purchasesRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await purchases.loadPurchase(idParam(request)) });
}));
purchasesRouter.post("/", canCreate, validate({ body: purchaseSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await purchases.createPurchase(bodyOf<PurchaseInput>(request), actorOf(request)) });
}));
purchasesRouter.put("/:id", canCreate, validate({ params: idParams, body: purchaseSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await purchases.updatePurchase(idParam(request), bodyOf<PurchaseInput>(request)) });
}));
purchasesRouter.post("/:id/order", canCreate, validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await purchases.markOrdered(idParam(request)) });
}));
purchasesRouter.post("/:id/cancel", canCreate, validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await purchases.cancelPurchase(idParam(request), actorOf(request)) });
}));
purchasesRouter.delete("/:id", canCreate, validate({ params: idParams }), asyncHandler(async (request, response) => {
  await purchases.deletePurchase(idParam(request));
  response.status(204).end();
}));
purchasesRouter.post("/:id/receive", canReceive, validate({ params: idParams, body: receiveSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await purchases.receiveGoods(idParam(request), bodyOf<ReceiveInput>(request), actorOf(request)) });
}));
purchasesRouter.post("/:id/receive-all", canReceive, validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await purchases.receiveAll(idParam(request), actorOf(request)) });
}));
purchasesRouter.post("/:id/payments", requirePermission(PERMISSIONS.PURCHASES_PAY), validate({ params: idParams, body: purchasePaymentSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await purchases.payPurchase(idParam(request), bodyOf<PurchasePaymentInput>(request), actorOf(request)) });
}));
purchasesRouter.post("/:id/returns", canReceive, validate({ params: idParams, body: purchaseReturnSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await purchases.returnToSupplier(idParam(request), bodyOf<PurchaseReturnInput>(request), actorOf(request)) });
}));
