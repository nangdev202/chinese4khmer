import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { dateRangeQuery, type DateRangeQuery } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { dashboardSummary, inventoryReport, salesReport } from "./reports.service.js";

export const reportsRouter = Router();
export const dashboardRouter = Router();

reportsRouter.get(
  "/sales",
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  validate({ query: dateRangeQuery }),
  asyncHandler(async (request, response) => {
    const range = queryOf<DateRangeQuery>(request);
    response.json({ data: await salesReport(range.start, range.endExclusive) });
  }),
);

reportsRouter.get(
  "/inventory",
  requirePermission(PERMISSIONS.REPORTS_VIEW, PERMISSIONS.INVENTORY_READ),
  asyncHandler(async (_request, response) => {
    response.json({ data: await inventoryReport() });
  }),
);

dashboardRouter.get(
  "/",
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  asyncHandler(async (_request, response) => {
    response.json({ data: await dashboardSummary() });
  }),
);
