import { Router } from "express";
import { API_PREFIX } from "@grocery/shared";
import { requireAuthentication } from "../middlewares/auth.middleware.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { categoriesRouter } from "../modules/categories/categories.routes.js";
import { customersRouter } from "../modules/customers/customers.routes.js";
import { expensesRouter } from "../modules/expenses/expenses.routes.js";
import { financeRouter } from "../modules/finance/finance.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";
import { inventoryRouter } from "../modules/inventory/inventory.routes.js";
import { productsRouter } from "../modules/products/products.routes.js";
import { purchasesRouter } from "../modules/purchases/purchases.routes.js";
import { dashboardRouter, reportsRouter } from "../modules/reports/reports.routes.js";
import { rolesRouter } from "../modules/roles/roles.routes.js";
import { salesRouter } from "../modules/sales/sales.routes.js";
import { settingsRouter } from "../modules/settings/settings.routes.js";
import { suppliersRouter } from "../modules/suppliers/suppliers.routes.js";
import { unitsRouter } from "../modules/units/units.routes.js";
import { usersRouter } from "../modules/users/users.routes.js";

export const apiRouter = Router();

// Public
apiRouter.use(`${API_PREFIX}/health`, healthRouter);
apiRouter.use(`${API_PREFIX}/auth`, authRouter);

// Everything below requires a signed-in user; each router checks its own permissions.
const protectedRoutes: [string, Router][] = [
  ["/dashboard", dashboardRouter],
  ["/categories", categoriesRouter],
  ["/units", unitsRouter],
  ["/products", productsRouter],
  ["/inventory", inventoryRouter],
  ["/suppliers", suppliersRouter],
  ["/customers", customersRouter],
  ["/purchases", purchasesRouter],
  ["/sales", salesRouter],
  ["/expenses", expensesRouter],
  ["/finance", financeRouter],
  ["/reports", reportsRouter],
  ["/users", usersRouter],
  ["/roles", rolesRouter],
  ["/settings", settingsRouter],
];

for (const [path, router] of protectedRoutes) {
  apiRouter.use(`${API_PREFIX}${path}`, requireAuthentication, router);
}
