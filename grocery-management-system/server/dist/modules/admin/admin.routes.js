import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validation.middleware.js";
import * as admin from "./admin.service.js";
export const adminRouter = Router();
adminRouter.use(requirePermission(PERMISSIONS.USERS_MANAGE, PERMISSIONS.SETTINGS_MANAGE));
adminRouter.get("/overview", asyncHandler(async (request, response) => {
    response.json({ data: await admin.adminOverview(request.sessionTokenHash) });
}));
adminRouter.delete("/sessions/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
    await admin.revokeSession(idParam(request), actorOf(request));
    response.status(204).end();
}));
//# sourceMappingURL=admin.routes.js.map