export const API_PREFIX = "/api";

export const APP_NAME = "Grocery Management";

export const AUTH_COOKIE = "gms_session";

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Utilities",
  "Wages",
  "Supplies",
  "Maintenance",
  "Marketing",
  "Transport",
  "Taxes & fees",
  "Other",
] as const;

export const PAYMENT_METHODS = ["CASH", "CARD", "MOBILE", "OTHER"] as const;

export const DEFAULT_STORE_SETTINGS = {
  storeName: "Green Grocer",
  address: "",
  phone: "",
  email: "",
  currency: "USD",
  locale: "en-US",
  receiptFooter: "Thank you for shopping with us!",
  lowStockAlerts: true,
};

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** Permission keys checked by the API and used to show/hide UI. Format: `<resource>:<action>`. */
export const PERMISSIONS = {
  DASHBOARD_VIEW: "dashboard:view",
  PRODUCTS_READ: "products:read",
  PRODUCTS_WRITE: "products:write",
  CATEGORIES_READ: "categories:read",
  CATEGORIES_WRITE: "categories:write",
  INVENTORY_READ: "inventory:read",
  INVENTORY_ADJUST: "inventory:adjust",
  PURCHASES_READ: "purchases:read",
  PURCHASES_WRITE: "purchases:write",
  SALES_READ: "sales:read",
  SALES_CREATE: "sales:create",
  SALES_REFUND: "sales:refund",
  CUSTOMERS_READ: "customers:read",
  CUSTOMERS_WRITE: "customers:write",
  SUPPLIERS_READ: "suppliers:read",
  SUPPLIERS_WRITE: "suppliers:write",
  EXPENSES_READ: "expenses:read",
  EXPENSES_WRITE: "expenses:write",
  FINANCE_READ: "finance:read",
  REPORTS_VIEW: "reports:view",
  USERS_MANAGE: "users:manage",
  SETTINGS_MANAGE: "settings:manage",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS = Object.values(PERMISSIONS) as Permission[];

export const DEFAULT_ROLES: Record<"Admin" | "Manager" | "Cashier", { description: string; permissions: Permission[] }> = {
  Admin: {
    description: "Full system access, including users and settings",
    permissions: ALL_PERMISSIONS,
  },
  Manager: {
    description: "Runs store operations: catalog, stock, purchasing, and reports",
    permissions: ALL_PERMISSIONS.filter((p) => p !== PERMISSIONS.USERS_MANAGE && p !== PERMISSIONS.SETTINGS_MANAGE),
  },
  Cashier: {
    description: "Point of sale and customer lookup",
    permissions: [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.PRODUCTS_READ,
      PERMISSIONS.CATEGORIES_READ,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.SALES_READ,
      PERMISSIONS.SALES_CREATE,
      PERMISSIONS.CUSTOMERS_READ,
      PERMISSIONS.CUSTOMERS_WRITE,
    ],
  },
};
