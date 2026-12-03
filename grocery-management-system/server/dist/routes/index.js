import { Router } from "express";
import { API_PREFIX } from "@grocery/shared";
import { requireAuthentication } from "../middlewares/auth.middleware.js";
import { adminRouter } from "../modules/admin/admin.routes.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { brandsRouter, categoriesRouter, unitsRouter } from "../modules/catalog/catalog.routes.js";
import { customersRouter } from "../modules/customers/customers.routes.js";
import { devicesRouter } from "../modules/devices/devices.routes.js";
import { expensesRouter } from "../modules/expenses/expenses.routes.js";
import { financeRouter } from "../modules/finance/finance.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";
import { onlineOrdersRouter } from "../modules/online-orders/online-orders.routes.js";
import { inventoryRouter } from "../modules/inventory/inventory.routes.js";
import { promotionsRouter } from "../modules/promotions/promotions.routes.js";
import { productsRouter } from "../modules/products/products.routes.js";
import { purchasesRouter } from "../modules/purchases/purchases.routes.js";
import { dashboardRouter, reportsRouter } from "../modules/reports/reports.routes.js";
import { auditRouter, rolesRouter } from "../modules/roles/roles.routes.js";
import { salesRouter, syncRouter } from "../modules/sales/sales.routes.js";
import { settingsRouter } from "../modules/settings/settings.routes.js";
import { shopRouter } from "../modules/shop/shop.routes.js";
import { shiftsRouter } from "../modules/shifts/shifts.routes.js";
import { suppliersRouter } from "../modules/suppliers/suppliers.routes.js";
import { usersRouter } from "../modules/users/users.routes.js";
export const apiRouter = Router();
// Public
apiRouter.use(`${API_PREFIX}/health`, healthRouter);
apiRouter.use(`${API_PREFIX}/auth`, authRouter);
// The customer online shop has its own shopper sign-in (see modules/shop).
apiRouter.use(`${API_PREFIX}/shop`, shopRouter);
// Everything below requires a signed-in user; each router checks its own permissions.
const protectedRoutes = [
    ["/dashboard", dashboardRouter],
    ["/categories", categoriesRouter],
    ["/units", unitsRouter],
    ["/brands", brandsRouter],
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
    ["/audit-logs", auditRouter],
    ["/sync", syncRouter],
    ["/shifts", shiftsRouter],
    ["/devices", devicesRouter],
    ["/online-orders", onlineOrdersRouter],
    ["/admin", adminRouter],
    ["/promotions", promotionsRouter],
];
for (const [path, router] of protectedRoutes) {
    apiRouter.use(`${API_PREFIX}${path}`, requireAuthentication, router);
}
//# sourceMappingURL=index.js.map