import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { currentUserId, hasPermission, requirePermission } from "../../middlewares/auth.middleware.js";
import { myDay } from "./my-day.service.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { dailyReport, profitLossReport, purchasesReport } from "./more-reports.service.js";
import { dailySchema, dateRangeQuery } from "./reports.schema.js";
import { dashboardSummary, inventoryReport, receivablesReport, salesReport } from "./reports.service.js";
export const reportsRouter = Router();
const canView = requirePermission(PERMISSIONS.REPORTS_VIEW);
reportsRouter.get("/sales", canView, validate({ query: dateRangeQuery }), asyncHandler(async (request, response) => {
    response.json({ data: await salesReport(queryOf(request)) });
}));
reportsRouter.get("/inventory", requirePermission(PERMISSIONS.REPORTS_VIEW, PERMISSIONS.INVENTORY_VIEW), asyncHandler(async (_request, response) => {
    response.json({ data: await inventoryReport() });
}));
reportsRouter.get("/receivables", requirePermission(PERMISSIONS.REPORTS_VIEW, PERMISSIONS.CUSTOMERS_COLLECT), asyncHandler(async (_request, response) => {
    response.json({ data: await receivablesReport() });
}));
reportsRouter.get("/profit-loss", canView, validate({ query: dateRangeQuery }), asyncHandler(async (request, response) => {
    response.json({ data: await profitLossReport(queryOf(request)) });
}));
reportsRouter.get("/purchases", canView, validate({ query: dateRangeQuery }), asyncHandler(async (request, response) => {
    response.json({ data: await purchasesReport(queryOf(request)) });
}));
/** End-of-day (Z) report for one store day; defaults to today. */
reportsRouter.get("/daily", requirePermission(PERMISSIONS.REPORTS_VIEW, PERMISSIONS.FINANCE_VIEW), validate({ query: dailySchema }), asyncHandler(async (request, response) => {
    response.json({ data: await dailyReport(queryOf(request)) });
}));
export const dashboardRouter = Router();
/** Your own day: sales, cash taken, open shift. Any signed-in user. */
dashboardRouter.get("/me", asyncHandler(async (request, response) => {
    response.json({ data: await myDay(currentUserId(request), hasPermission(request, PERMISSIONS.ONLINE_ORDERS_MANAGE)) });
}));
dashboardRouter.get("/", requirePermission(PERMISSIONS.DASHBOARD_VIEW), asyncHandler(async (_request, response) => {
    response.json({ data: await dashboardSummary() });
}));
//# sourceMappingURL=reports.routes.js.map