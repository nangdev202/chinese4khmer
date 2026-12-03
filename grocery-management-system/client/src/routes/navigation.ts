import {
  BarChart3,
  Boxes,
  CreditCard,
  LayoutDashboard,
  Package,
  Receipt,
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
  description: string;
};

/** Single source of truth for sidebar links, page titles, and placeholder routes. */
export const navigation: NavItem[] = [
  { label: "Dashboard", path: "/", icon: LayoutDashboard, section: "workspace", description: "Store overview" },
  { label: "Products", path: "/products", icon: Package, section: "workspace", description: "Manage your product catalog, prices, and barcodes." },
  { label: "Inventory", path: "/inventory", icon: Boxes, section: "workspace", description: "Track stock levels, adjustments, and low-stock alerts." },
  { label: "Purchases", path: "/purchases", icon: ShoppingBasket, section: "workspace", description: "Create purchase orders and receive stock from suppliers." },
  { label: "Sales", path: "/sales", icon: ShoppingCart, section: "workspace", description: "Ring up sales and review past transactions." },
  { label: "Customers", path: "/customers", icon: Users, section: "workspace", description: "Keep customer contacts and purchase history." },
  { label: "Finance", path: "/finance", icon: CreditCard, section: "workspace", description: "Follow income, expenses, and cash flow." },
  { label: "Categories", path: "/categories", icon: Tags, section: "manage", description: "Group products into categories." },
  { label: "Suppliers", path: "/suppliers", icon: Truck, section: "manage", description: "Manage the vendors you buy from." },
  { label: "Expenses", path: "/expenses", icon: Receipt, section: "manage", description: "Record rent, utilities, wages, and other costs." },
  { label: "Reports", path: "/reports", icon: BarChart3, section: "manage", description: "Sales, stock, and profit reports." },
  { label: "Settings", path: "/settings", icon: Settings, section: "manage", description: "Store details, taxes, receipts, and users." },
];

export function findNavItem(pathname: string): NavItem | undefined {
  if (pathname === "/") return navigation[0];
  return navigation.find((item) => item.path !== "/" && (pathname === item.path || pathname.startsWith(`${item.path}/`)));
}
