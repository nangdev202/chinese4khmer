import { lazy, Suspense, type ReactElement } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../app/AuthProvider";
import { AppLayout } from "../components/layout/AppLayout";
import { FeaturePlaceholder } from "../components/shared/FeaturePlaceholder";
import { Spinner } from "../components/ui/Common";
import { LoginPage } from "../features/auth/LoginPage";
import { CategoriesPage } from "../features/categories/CategoriesPage";
import { CustomersPage } from "../features/customers/CustomersPage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { MyDayPage } from "../features/dashboard/MyDayPage";
import { OnlineOrdersPage } from "../features/online-orders/OnlineOrdersPage";
import { ProfilePage } from "../features/account/ProfilePage";
import { ExpensesPage } from "../features/expenses/ExpensesPage";
import { FinancePage } from "../features/finance/FinancePage";
import { ShiftsPage } from "../features/shifts/ShiftsPage";
import { InventoryPage } from "../features/inventory/InventoryPage";
import { PosPage } from "../features/pos/PosPage";
import { ProductsPage } from "../features/products/ProductsPage";
import { PurchaseEditorPage } from "../features/purchases/PurchaseEditorPage";
import { PurchasesPage } from "../features/purchases/PurchasesPage";
import { ReportsPage } from "../features/reports/ReportsPage";
import { SalesPage } from "../features/sales/SalesPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { SuppliersPage } from "../features/suppliers/SuppliersPage";
import { canOpen, navigation, type NavItem } from "./navigation";

// The public shop is its own bundle: customers don't download the back office, and vice versa.
const ShopApp = lazy(() => import("../features/shop/ShopApp").then((m) => ({ default: m.ShopApp })));

const pages: Record<string, ReactElement> = {
  "/": <DashboardPage />,
  "/my-day": <MyDayPage />,
  "/account": <ProfilePage />,
  "/online-orders": <OnlineOrdersPage />,
  "/pos": <PosPage />,
  "/sales": <SalesPage />,
  "/products": <ProductsPage />,
  "/inventory": <InventoryPage />,
  "/purchases": <PurchasesPage />,
  "/customers": <CustomersPage />,
  "/finance": <FinancePage />,
  "/shifts": <ShiftsPage />,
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

function Guard({ item, children }: { item: Pick<NavItem, "permissions" | "requireAll">; children: ReactElement }) {
  const { can } = useAuth();
  if (!canOpen(item as NavItem, can)) return <NoAccess />;
  return children;
}

/** Admins and managers land on the store dashboard; other staff on their own day. */
function Home() {
  const { can } = useAuth();
  if (canOpen(navigation[0]!, can)) return pages["/"]!;
  return <Navigate to="/my-day" replace />;
}

function NoAccess() {
  return <FeaturePlaceholder eyebrow="403" title="No access" description="Your role does not include this page. Ask a store admin if you need it." />;
}

function LoginRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="full-page-center"><Spinner /></div>;
  if (!user) return <LoginPage />;
  // Return to the page that sent the user to sign in.
  const from = (location.state as { from?: string } | null)?.from;
  return <Navigate to={from && !from.startsWith("/login") ? from : "/"} replace />;
}

export function AppRoutes() {
  const purchases = navigation.find((n) => n.path === "/purchases")!;
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      {/* The public customer shop, with its own layout and shopper sign-in. */}
      <Route path="/shop/*" element={<Suspense fallback={<div className="full-page-center"><Spinner /></div>}><ShopApp /></Suspense>} />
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
            <Route key={item.path} path={item.path} element={<Guard item={item}>{pages[item.path]!}</Guard>} />
          ))}
        <Route path="/purchases/:id" element={<Guard item={purchases}><PurchaseEditorPage /></Guard>} />
        <Route path="*" element={<FeaturePlaceholder eyebrow="404" title="Page not found" description="The page you are looking for does not exist or has moved." />} />
      </Route>
    </Routes>
  );
}
