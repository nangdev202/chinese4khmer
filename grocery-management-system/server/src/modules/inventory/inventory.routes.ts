import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import {
  adjustmentListSchema,
  adjustmentSchema,
  batchListSchema,
  batchUpdateSchema,
  movementListSchema,
  type AdjustmentInput,
  type AdjustmentListQuery,
  type BatchListQuery,
  type BatchUpdateInput,
  type MovementListQuery,
} from "./inventory.schema.js";
import * as inventory from "./inventory.service.js";

export const inventoryRouter = Router();
inventoryRouter.use(requirePermission(PERMISSIONS.INVENTORY_VIEW, PERMISSIONS.INVENTORY_ADJUST));
const canAdjust = requirePermission(PERMISSIONS.INVENTORY_ADJUST);

inventoryRouter.get("/batches", validate({ query: batchListSchema }), asyncHandler(async (request, response) => {
  response.json(await inventory.listBatches(queryOf<BatchListQuery>(request)));
}));
inventoryRouter.patch("/batches/:id", canAdjust, validate({ params: idParams, body: batchUpdateSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await inventory.updateBatch(idParam(request), bodyOf<BatchUpdateInput>(request), actorOf(request)) });
}));
inventoryRouter.get("/movements", validate({ query: movementListSchema }), asyncHandler(async (request, response) => {
  response.json(await inventory.listMovements(queryOf<MovementListQuery>(request)));
}));
inventoryRouter.get("/adjustments", validate({ query: adjustmentListSchema }), asyncHandler(async (request, response) => {
  response.json(await inventory.listAdjustments(queryOf<AdjustmentListQuery>(request)));
}));
inventoryRouter.get("/adjustments/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await inventory.getAdjustment(idParam(request)) });
}));
inventoryRouter.post("/adjustments", canAdjust, validate({ body: adjustmentSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await inventory.createAdjustment(bodyOf<AdjustmentInput>(request), actorOf(request)) });
}));
/** Writes off every expired batch that still holds stock, as one EXPIRED adjustment. */
inventoryRouter.post("/write-off-expired", canAdjust, asyncHandler(async (request, response) => {
  response.status(201).json({ data: await inventory.writeOffExpired(actorOf(request)) });
}));
