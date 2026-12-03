import { PERMISSIONS, type Permission } from "@grocery/shared";
import {
  BarChart3,
  Boxes,
  Clock,
  CreditCard,
  Globe,
  LayoutDashboard,
  Package,
  Receipt,
  ScanBarcode,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Sun,
  Tags,
  Truck,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavSection = "work" | "store" | "money" | "admin";

export type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
  section: NavSection;
  /** User needs at least one of these to see the link and open the page. Empty = every signed-in user. */
  permissions: Permission[];
  /** ...and all of these. */
  requireAll?: Permission[];
  /** Kept out of the sidebar (reached from elsewhere, e.g. the profile card). */
  hidden?: boolean;
  /** Shows a live count next to the link. */
  badge?: "onlineOrders";
};

export const NAV_SECTIONS: { id: NavSection; label: string }[] = [
  { id: "work", label: "MY WORK" },
  { id: "store", label: "STORE" },
  { id: "money", label: "MONEY" },
  { id: "admin", label: "ADMIN" },
];

/**
 * Single source of truth for sidebar links, page titles, and route guards. Admins and managers land
 * on the store dashboard; everyone else (cashiers) lands on their own "My day" page.
 */
export const navigation: NavItem[] = [
  { label: "Dashboard", path: "/", icon: LayoutDashboard, section: "work", permissions: [PERMISSIONS.REPORTS_VIEW], requireAll: [PERMISSIONS.DASHBOARD_VIEW] },
  { label: "My day", path: "/my-day", icon: Sun, section: "work", permissions: [] },
  { label: "Point of sale", path: "/pos", icon: ScanBarcode, section: "work", permissions: [PERMISSIONS.SALES_CREATE] },
  { label: "Online orders", path: "/online-orders", icon: Globe, section: "work", permissions: [PERMISSIONS.ONLINE_ORDERS_MANAGE], badge: "onlineOrders" },
  { label: "Till shifts", path: "/shifts", icon: Clock, section: "work", permissions: [PERMISSIONS.SALES_CREATE, PERMISSIONS.FINANCE_VIEW] },
  { label: "Sales", path: "/sales", icon: ShoppingCart, section: "work", permissions: [PERMISSIONS.SALES_VIEW] },
  { label: "Products", path: "/products", icon: Package, section: "store", permissions: [PERMISSIONS.PRODUCTS_VIEW] },
  { label: "Inventory", path: "/inventory", icon: Boxes, section: "store", permissions: [PERMISSIONS.INVENTORY_VIEW] },
  { label: "Purchases", path: "/purchases", icon: ShoppingBasket, section: "store", permissions: [PERMISSIONS.PURCHASES_VIEW] },
  { label: "Customers", path: "/customers", icon: Users, section: "store", permissions: [PERMISSIONS.CUSTOMERS_VIEW] },
  { label: "Suppliers", path: "/suppliers", icon: Truck, section: "store", permissions: [PERMISSIONS.SUPPLIERS_VIEW] },
  { label: "Catalog", path: "/categories", icon: Tags, section: "store", permissions: [PERMISSIONS.PRODUCTS_VIEW] },
  { label: "Finance", path: "/finance", icon: CreditCard, section: "money", permissions: [PERMISSIONS.FINANCE_VIEW] },
  { label: "Expenses", path: "/expenses", icon: Receipt, section: "money", permissions: [PERMISSIONS.EXPENSES_VIEW] },
  { label: "Reports", path: "/reports", icon: BarChart3, section: "money", permissions: [PERMISSIONS.REPORTS_VIEW] },
  { label: "Settings", path: "/settings", icon: Settings, section: "admin", permissions: [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.USERS_MANAGE, PERMISSIONS.AUDIT_VIEW] },
  { label: "My profile", path: "/account", icon: UserRound, section: "admin", permissions: [], hidden: true },
];

/** Whether a user with `can` may open the page. */
export const canOpen = (item: NavItem, can: (...p: Permission[]) => boolean) =>
  (item.permissions.length === 0 || can(...item.permissions)) && (item.requireAll ?? []).every((p) => can(p));

export function findNavItem(pathname: string): NavItem | undefined {
  if (pathname === "/") return navigation[0];
  return navigation.find((item) => item.path !== "/" && (pathname === item.path || pathname.startsWith(`${item.path}/`)));
}
