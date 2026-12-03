import { Outlet, useLocation } from "react-router-dom";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { findNavItem } from "../../routes/navigation";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppLayout() {
  const { pathname } = useLocation();
  const title = findNavItem(pathname)?.label ?? "Not found";
  useDocumentTitle(title);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-area">
        <Topbar title={title} />
        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
