import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { findNavItem } from "../../routes/navigation";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppLayout() {
  const { pathname } = useLocation();
  const title = findNavItem(pathname)?.label ?? "Not found";
  const [menuOpen, setMenuOpen] = useState(false);
  useDocumentTitle(title);

  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <div className={`app-shell${pathname === "/pos" ? " app-shell-pos" : ""}`}>
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <main className="main-area">
        <Topbar title={title} onMenu={() => setMenuOpen(true)} />
        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
