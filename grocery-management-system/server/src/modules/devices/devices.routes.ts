import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { deviceUpdateSchema, syncOperationListSchema, type DeviceUpdateInput, type SyncOperationListQuery } from "./devices.schema.js";
import * as devices from "./devices.service.js";

/**
 * Tills register themselves the first time they sync. Admins can rename or disable a device
 * (a disabled till's offline sales are refused) and review sync results.
 */
export const devicesRouter = Router();
devicesRouter.use(requirePermission(PERMISSIONS.SETTINGS_MANAGE));

devicesRouter.get("/", asyncHandler(async (_request, response) => {
  response.json({ data: await devices.listDevices() });
}));
devicesRouter.get("/sync-operations", validate({ query: syncOperationListSchema }), asyncHandler(async (request, response) => {
  response.json(await devices.listSyncOperations(queryOf<SyncOperationListQuery>(request)));
}));
devicesRouter.patch("/:id", validate({ params: idParams, body: deviceUpdateSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await devices.updateDevice(idParam(request), bodyOf<DeviceUpdateInput>(request), actorOf(request)) });
}));
