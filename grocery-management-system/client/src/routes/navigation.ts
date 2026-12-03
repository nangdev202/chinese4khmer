import { PERMISSIONS, type Permission } from "@grocery/shared";
import {
  BarChart3,
  Boxes,
  CreditCard,
  LayoutDashboard,
  Package,
  Receipt,
  ScanBarcode,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Tags,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
  section: "workspace" | "manage";
  /** User needs at least one of these to see the link and open the page. */
  permissions: Permission[];
};

/** Single source of truth for sidebar links, page titles, and route guards. */
export const navigation: NavItem[] = [
  { label: "Dashboard", path: "/", icon: LayoutDashboard, section: "workspace", permissions: [PERMISSIONS.DASHBOARD_VIEW] },
  { label: "Point of sale", path: "/pos", icon: ScanBarcode, section: "workspace", permissions: [PERMISSIONS.SALES_CREATE] },
  { label: "Sales", path: "/sales", icon: ShoppingCart, section: "workspace", permissions: [PERMISSIONS.SALES_READ] },
  { label: "Products", path: "/products", icon: Package, section: "workspace", permissions: [PERMISSIONS.PRODUCTS_READ] },
  { label: "Inventory", path: "/inventory", icon: Boxes, section: "workspace", permissions: [PERMISSIONS.INVENTORY_READ] },
  { label: "Purchases", path: "/purchases", icon: ShoppingBasket, section: "workspace", permissions: [PERMISSIONS.PURCHASES_READ] },
  { label: "Customers", path: "/customers", icon: Users, section: "workspace", permissions: [PERMISSIONS.CUSTOMERS_READ] },
  { label: "Finance", path: "/finance", icon: CreditCard, section: "workspace", permissions: [PERMISSIONS.FINANCE_READ] },
  { label: "Categories", path: "/categories", icon: Tags, section: "manage", permissions: [PERMISSIONS.CATEGORIES_READ] },
  { label: "Suppliers", path: "/suppliers", icon: Truck, section: "manage", permissions: [PERMISSIONS.SUPPLIERS_READ] },
  { label: "Expenses", path: "/expenses", icon: Receipt, section: "manage", permissions: [PERMISSIONS.EXPENSES_READ] },
  { label: "Reports", path: "/reports", icon: BarChart3, section: "manage", permissions: [PERMISSIONS.REPORTS_VIEW] },
  { label: "Settings", path: "/settings", icon: Settings, section: "manage", permissions: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.USERS_MANAGE, PERMISSIONS.PRODUCTS_WRITE] },
];

export function findNavItem(pathname: string): NavItem | undefined {
  if (pathname === "/") return navigation[0];
  return navigation.find((item) => item.path !== "/" && (pathname === item.path || pathname.startsWith(`${item.path}/`)));
}
