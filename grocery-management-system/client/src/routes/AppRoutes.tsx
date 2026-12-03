import type { Permission } from "@grocery/shared";
import type { ReactElement } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../app/AuthProvider";
import { AppLayout } from "../components/layout/AppLayout";
import { FeaturePlaceholder } from "../components/shared/FeaturePlaceholder";
import { Spinner } from "../components/ui/Common";
import { LoginPage } from "../features/auth/LoginPage";
import { CategoriesPage } from "../features/categories/CategoriesPage";
import { CustomersPage } from "../features/customers/CustomersPage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { ExpensesPage } from "../features/expenses/ExpensesPage";
import { FinancePage } from "../features/finance/FinancePage";
import { InventoryPage } from "../features/inventory/InventoryPage";
import { PosPage } from "../features/pos/PosPage";
import { ProductsPage } from "../features/products/ProductsPage";
import { PurchaseEditorPage } from "../features/purchases/PurchaseEditorPage";
import { PurchasesPage } from "../features/purchases/PurchasesPage";
import { ReportsPage } from "../features/reports/ReportsPage";
import { SalesPage } from "../features/sales/SalesPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { SuppliersPage } from "../features/suppliers/SuppliersPage";
import { navigation } from "./navigation";

const pages: Record<string, ReactElement> = {
  "/": <DashboardPage />,
  "/pos": <PosPage />,
  "/sales": <SalesPage />,
  "/products": <ProductsPage />,
  "/inventory": <InventoryPage />,
  "/purchases": <PurchasesPage />,
  "/customers": <CustomersPage />,
  "/finance": <FinancePage />,
  "/categories": <CategoriesPage />,
  "/suppliers": <SuppliersPage />,
  "/expenses": <ExpensesPage />,
  "/reports": <ReportsPage />,
  "/settings": <SettingsPage />,
};

function RequireAuth({ children }: { children: ReactElement }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="full-page-center"><Spinner /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

function Guard({ permissions, children }: { permissions: Permission[]; children: ReactElement }) {
  const { can } = useAuth();
  if (!can(...permissions)) return <NoAccess />;
  return children;
}

/** Signed-in users without dashboard access land on their first permitted page. */
function Home() {
  const { can } = useAuth();
  const first = navigation.find((item) => can(...item.permissions));
  if (!first) return <NoAccess />;
  if (first.path !== "/") return <Navigate to={first.path} replace />;
  return pages["/"]!;
}

function NoAccess() {
  return <FeaturePlaceholder eyebrow="403" title="No access" description="Your role does not include this page. Ask a store admin if you need it." />;
}

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="full-page-center"><Spinner /></div>;
  return user ? <Navigate to="/" replace /> : <LoginPage />;
}

export function AppRoutes() {
  const purchases = navigation.find((n) => n.path === "/purchases")!;
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<Home />} />
        {navigation
          .filter((item) => item.path !== "/")
          .map((item) => (
            <Route key={item.path} path={item.path} element={<Guard permissions={item.permissions}>{pages[item.path]!}</Guard>} />
          ))}
        <Route path="/purchases/:id" element={<Guard permissions={purchases.permissions}><PurchaseEditorPage /></Guard>} />
        <Route path="*" element={<FeaturePlaceholder eyebrow="404" title="Page not found" description="The page you are looking for does not exist or has moved." />} />
      </Route>
    </Routes>
  );
}
