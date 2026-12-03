import { PERMISSIONS } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { Bell, Menu, ScanBarcode } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../app/AuthProvider";
import { useStoreSettings } from "../../app/SettingsProvider";
import { productsApi } from "../../lib/api";

export function Topbar({ title, onMenu }: { title: string; onMenu: () => void }) {
  const { can } = useAuth();
  const { lowStockAlerts } = useStoreSettings();
  const canSeeStock = can(PERMISSIONS.INVENTORY_VIEW);

  const { data } = useQuery({
    queryKey: ["products", "alerts"],
    queryFn: async () => {
      const [low, out] = await Promise.all([productsApi.list({ stock: "low_stock", active: true, pageSize: 1 }), productsApi.list({ stock: "out_of_stock", active: true, pageSize: 1 })]);
      return low.meta.total + out.meta.total;
    },
    enabled: canSeeStock && lowStockAlerts,
    refetchInterval: 5 * 60_000,
  });

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button type="button" className="icon-button menu-button" onClick={onMenu} aria-label="Open menu">
          <Menu size={20} />
        </button>
        <div className="breadcrumbs">
          <span>Workspace</span>
          <span className="crumb-slash">/</span>
          <strong>{title}</strong>
        </div>
      </div>
      <div className="topbar-actions">
        {can(PERMISSIONS.SALES_CREATE) && (
          <Link to="/pos" className="button button-primary topbar-pos">
            <ScanBarcode size={16} /> <span>New sale</span>
          </Link>
        )}
        {canSeeStock && lowStockAlerts && (
          <Link to="/inventory?stock=low_stock" className="icon-button notification-button" aria-label={`${data ?? 0} stock alerts`} title={data ? `${data} products need restocking` : "No stock alerts"}>
            <Bell size={18} />
            {!!data && <span className="notification-count">{data > 99 ? "99+" : data}</span>}
          </Link>
        )}
      </div>
    </header>
  );
}
