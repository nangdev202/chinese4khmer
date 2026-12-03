import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import {
  paymentSchema,
  quoteSchema,
  returnSchema,
  saleListSchema,
  saleSchema,
  syncSchema,
  voidSchema,
  type QuoteInput,
  type ReturnInput,
  type SaleInput,
  type SaleListQuery,
  type SalePaymentInput,
  type SyncInput,
  type VoidInput,
} from "./sales.schema.js";
import * as sales from "./sales.service.js";
import { syncSales } from "./sync.service.js";

export const salesRouter = Router();

salesRouter.post("/quote", requirePermission(PERMISSIONS.SALES_CREATE), validate({ body: quoteSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await sales.quote(bodyOf<QuoteInput>(request)) });
}));
salesRouter.post("/", requirePermission(PERMISSIONS.SALES_CREATE), validate({ body: saleSchema }), asyncHandler(async (request, response) => {
  const { sale, duplicate } = await sales.ringUpSale(bodyOf<SaleInput>(request), actorOf(request));
  response.status(duplicate ? 200 : 201).json({ data: sale });
}));
salesRouter.get("/", requirePermission(PERMISSIONS.SALES_VIEW), validate({ query: saleListSchema }), asyncHandler(async (request, response) => {
  response.json(await sales.listSales(queryOf<SaleListQuery>(request), actorOf(request)));
}));
salesRouter.get("/:id", requirePermission(PERMISSIONS.SALES_VIEW, PERMISSIONS.SALES_CREATE), validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await sales.loadSale(idParam(request)) });
}));
salesRouter.post("/:id/payments", requirePermission(PERMISSIONS.CUSTOMERS_COLLECT, PERMISSIONS.SALES_CREATE), validate({ params: idParams, body: paymentSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await sales.paySale(idParam(request), bodyOf<SalePaymentInput>(request), actorOf(request)) });
}));
salesRouter.post("/:id/returns", requirePermission(PERMISSIONS.SALES_RETURN), validate({ params: idParams, body: returnSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await sales.returnSale(idParam(request), bodyOf<ReturnInput>(request), actorOf(request)) });
}));
salesRouter.post("/:id/void", requirePermission(PERMISSIONS.SALES_VOID), validate({ params: idParams, body: voidSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await sales.voidSale(idParam(request), bodyOf<VoidInput>(request).reason, actorOf(request)) });
}));

/** Offline tills post the sales they queued while the API was unreachable. */
export const syncRouter = Router();

syncRouter.post("/sales", requirePermission(PERMISSIONS.SALES_CREATE), validate({ body: syncSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await syncSales(bodyOf<SyncInput>(request), actorOf(request)) });
}));
