import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf } from "../../lib/http.js";
import { dateRangeQuery, type DateRangeQuery } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { cashAccountsWithBalances } from "../settings/settings.service.js";
import { manualSchema, transactionListSchema, transferSchema, type ManualInput, type TransactionListQuery, type TransferInput } from "./finance.schema.js";
import * as finance from "./finance.service.js";

export const financeRouter = Router();
financeRouter.use(requirePermission(PERMISSIONS.FINANCE_VIEW, PERMISSIONS.FINANCE_MANAGE));
const canManage = requirePermission(PERMISSIONS.FINANCE_MANAGE);

financeRouter.get("/accounts", asyncHandler(async (_request, response) => {
  response.json({ data: await cashAccountsWithBalances() });
}));
financeRouter.get("/transactions", validate({ query: transactionListSchema }), asyncHandler(async (request, response) => {
  response.json(await finance.listTransactions(queryOf<TransactionListQuery>(request)));
}));
financeRouter.get("/summary", validate({ query: dateRangeQuery }), asyncHandler(async (request, response) => {
  response.json({ data: await finance.financeSummary(queryOf<DateRangeQuery>(request)) });
}));
financeRouter.post("/transactions", canManage, validate({ body: manualSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await finance.recordManualTransaction(bodyOf<ManualInput>(request), actorOf(request)) });
}));
financeRouter.post("/transfers", canManage, validate({ body: transferSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await finance.transfer(bodyOf<TransferInput>(request), actorOf(request)) });
}));
