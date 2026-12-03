import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { activeSchema, promotionListSchema, promotionSchema, reportSchema } from "./promotions.schema.js";
import * as promotions from "./promotions.service.js";
export const promotionsRouter = Router();
const canManage = requirePermission(PERMISSIONS.PROMOTIONS_MANAGE);
/** Live promotions for the till's local pricing. Anyone who can sell. */
promotionsRouter.get("/active", requirePermission(PERMISSIONS.SALES_CREATE, PERMISSIONS.PROMOTIONS_MANAGE), asyncHandler(async (_request, response) => {
    response.json({ data: await promotions.activeForStore() });
}));
promotionsRouter.get("/report", requirePermission(PERMISSIONS.PROMOTIONS_MANAGE, PERMISSIONS.REPORTS_VIEW), validate({ query: reportSchema }), asyncHandler(async (request, response) => {
    response.json({ data: await promotions.promotionReport(queryOf(request)) });
}));
promotionsRouter.get("/", canManage, validate({ query: promotionListSchema }), asyncHandler(async (request, response) => {
    response.json(await promotions.listPromotions(queryOf(request)));
}));
promotionsRouter.get("/:id", canManage, validate({ params: idParams }), asyncHandler(async (request, response) => {
    response.json({ data: await promotions.getPromotion(idParam(request)) });
}));
promotionsRouter.post("/", canManage, validate({ body: promotionSchema }), asyncHandler(async (request, response) => {
    response.status(201).json({ data: await promotions.createPromotion(bodyOf(request), actorOf(request)) });
}));
promotionsRouter.put("/:id", canManage, validate({ params: idParams, body: promotionSchema }), asyncHandler(async (request, response) => {
    response.json({ data: await promotions.updatePromotion(idParam(request), bodyOf(request), actorOf(request)) });
}));
promotionsRouter.post("/:id/active", canManage, validate({ params: idParams, body: activeSchema }), asyncHandler(async (request, response) => {
    response.json({ data: await promotions.setPromotionActive(idParam(request), bodyOf(request).isActive, actorOf(request)) });
}));
promotionsRouter.post("/:id/duplicate", canManage, validate({ params: idParams }), asyncHandler(async (request, response) => {
    response.status(201).json({ data: await promotions.duplicatePromotion(idParam(request), actorOf(request)) });
}));
promotionsRouter.delete("/:id", canManage, validate({ params: idParams }), asyncHandler(async (request, response) => {
    await promotions.deletePromotion(idParam(request), actorOf(request));
    response.status(204).end();
}));
//# sourceMappingURL=promotions.routes.js.map