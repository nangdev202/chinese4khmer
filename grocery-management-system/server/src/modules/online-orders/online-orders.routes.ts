import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import {
  cancelOrderSchema,
  completeOrderSchema,
  orderListSchema,
  orderStatusSchema,
  type CancelOrderInput,
  type CompleteOrderInput,
  type OrderListQuery,
  type OrderStatusInput,
} from "./online-orders.schema.js";
import * as orders from "./online-orders.service.js";

/** Staff side of the online shop: confirm, pack, dispatch, hand over (as a sale) or cancel orders. */
export const onlineOrdersRouter = Router();
onlineOrdersRouter.use(requirePermission(PERMISSIONS.ONLINE_ORDERS_MANAGE));

onlineOrdersRouter.get("/", validate({ query: orderListSchema }), asyncHandler(async (request, response) => {
  response.json(await orders.listOrders(queryOf<OrderListQuery>(request)));
}));
onlineOrdersRouter.get("/counts", asyncHandler(async (_request, response) => {
  response.json({ data: await orders.orderCounts() });
}));
onlineOrdersRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await orders.getOrder(idParam(request)) });
}));
onlineOrdersRouter.post("/:id/status", validate({ params: idParams, body: orderStatusSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await orders.setOrderStatus(idParam(request), bodyOf<OrderStatusInput>(request), actorOf(request)) });
}));
onlineOrdersRouter.post("/:id/cancel", validate({ params: idParams, body: cancelOrderSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await orders.cancelOrder(idParam(request), bodyOf<CancelOrderInput>(request), actorOf(request)) });
}));
onlineOrdersRouter.post("/:id/complete", requirePermission(PERMISSIONS.SALES_CREATE), validate({ params: idParams, body: completeOrderSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await orders.completeOrder(idParam(request), bodyOf<CompleteOrderInput>(request), actorOf(request)) });
}));
