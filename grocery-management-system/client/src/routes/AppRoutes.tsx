import type { ReactElement } from "react";
import { Route, Routes } from "react-router-dom";
import { AppLayout } from "../components/layout/AppLayout";
import { FeaturePlaceholder } from "../components/shared/FeaturePlaceholder";
import { CategoriesPage } from "../features/categories/CategoriesPage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { navigation } from "./navigation";

/** Routes with a real page. Every other navigation entry renders a placeholder until it is built. */
const implemented: Record<string, ReactElement> = {
  "/": <DashboardPage />,
  "/categories": <CategoriesPage />,
};

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        {navigation.map(({ path, label, description }) => (
          <Route
            key={path}
            path={path}
            element={implemented[path] ?? <FeaturePlaceholder title={label} description={description} />}
          />
        ))}
        <Route
          path="*"
          element={<FeaturePlaceholder eyebrow="404" title="Page not found" description="The page you are looking for does not exist or has moved." />}
        />
      </Route>
    </Routes>
  );
}
