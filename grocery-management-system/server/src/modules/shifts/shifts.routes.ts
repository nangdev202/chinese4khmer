import { PERMISSIONS } from "@grocery/shared";
import { Router, type Request } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { HttpError } from "../../lib/http-error.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { currentUserId, hasPermission, requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { closeShiftSchema, openShiftSchema, shiftCashSchema, shiftListSchema, type CloseShiftInput, type OpenShiftInput, type ShiftCashInput, type ShiftListQuery } from "./shifts.schema.js";
import * as shifts from "./shifts.service.js";

/**
 * Till shifts: a cashier opens a shift with the float in the drawer, rings up sales (cash they take
 * is tagged with the shift), records pay-ins/pay-outs, then counts the drawer at close. The
 * difference from the expected amount is posted as over/short so the cash account matches reality.
 */
export const shiftsRouter = Router();
shiftsRouter.use(requirePermission(PERMISSIONS.SALES_CREATE, PERMISSIONS.FINANCE_VIEW, PERMISSIONS.FINANCE_MANAGE));

const seesAll = (request: Request) => hasPermission(request, PERMISSIONS.FINANCE_VIEW) || hasPermission(request, PERMISSIONS.FINANCE_MANAGE);

shiftsRouter.get("/", validate({ query: shiftListSchema }), asyncHandler(async (request, response) => {
  response.json(await shifts.listShifts(queryOf<ShiftListQuery>(request), actorOf(request), seesAll(request)));
}));
shiftsRouter.get("/current", asyncHandler(async (request, response) => {
  response.json({ data: await shifts.currentShift(currentUserId(request)) });
}));
shiftsRouter.post("/open", requirePermission(PERMISSIONS.SALES_CREATE), validate({ body: openShiftSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await shifts.openShift(bodyOf<OpenShiftInput>(request), actorOf(request)) });
}));
shiftsRouter.post("/current/cash", requirePermission(PERMISSIONS.SALES_CREATE), validate({ body: shiftCashSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await shifts.recordShiftCash(bodyOf<ShiftCashInput>(request), actorOf(request)) });
}));
shiftsRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  const detail = await shifts.shiftDetail(idParam(request));
  // Cashiers see their own shifts; finance users see everyone's.
  if (BigInt(detail.cashier.id) !== currentUserId(request) && !seesAll(request)) throw HttpError.forbidden("You can only see your own shifts");
  response.json({ data: detail });
}));
shiftsRouter.post("/:id/close", validate({ params: idParams, body: closeShiftSchema }), asyncHandler(async (request, response) => {
  response.json({ data: await shifts.closeShift(idParam(request), bodyOf<CloseShiftInput>(request), actorOf(request), hasPermission(request, PERMISSIONS.FINANCE_MANAGE)) });
}));
