import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { expenseCategorySchema, expenseListSchema, expenseSchema, expenseUpdateSchema, voidSchema, } from "./expenses.schema.js";
import * as expenses from "./expenses.service.js";
export const expensesRouter = Router();
expensesRouter.use(requirePermission(PERMISSIONS.EXPENSES_VIEW, PERMISSIONS.EXPENSES_MANAGE));
const canManage = requirePermission(PERMISSIONS.EXPENSES_MANAGE);
expensesRouter.get("/categories", asyncHandler(async (_request, response) => {
    response.json({ data: await expenses.listExpenseCategories() });
}));
expensesRouter.post("/categories", canManage, validate({ body: expenseCategorySchema }), asyncHandler(async (request, response) => {
    response.status(201).json({ data: await expenses.createExpenseCategory(bodyOf(request)) });
}));
expensesRouter.patch("/categories/:id", canManage, validate({ params: idParams, body: expenseCategorySchema.partial() }), asyncHandler(async (request, response) => {
    response.json({ data: await expenses.updateExpenseCategory(idParam(request), bodyOf(request)) });
}));
expensesRouter.get("/", validate({ query: expenseListSchema }), asyncHandler(async (request, response) => {
    response.json(await expenses.listExpenses(queryOf(request)));
}));
expensesRouter.post("/", canManage, validate({ body: expenseSchema }), asyncHandler(async (request, response) => {
    response.status(201).json({ data: await expenses.createExpense(bodyOf(request), actorOf(request)) });
}));
expensesRouter.patch("/:id", canManage, validate({ params: idParams, body: expenseUpdateSchema }), asyncHandler(async (request, response) => {
    response.json({ data: await expenses.updateExpense(idParam(request), bodyOf(request)) });
}));
expensesRouter.post("/:id/void", canManage, validate({ params: idParams, body: voidSchema }), asyncHandler(async (request, response) => {
    response.json({ data: await expenses.voidExpense(idParam(request), bodyOf(request).reason, actorOf(request)) });
}));
//# sourceMappingURL=expenses.routes.js.map