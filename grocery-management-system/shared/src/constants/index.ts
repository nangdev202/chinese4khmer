export const API_PREFIX = "/api";

export const APP_NAME = "Grocery Management";

export const AUTH_COOKIE = "gms_session";

/** Online-shop customers sign in separately from staff, with their own cookie. */
export const SHOP_COOKIE = "gms_shop";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** Base (accounting) currency. Every document also stores its value in KHR. */
export const BASE_CURRENCY = "KHR";
export const CURRENCIES = ["KHR", "USD"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const PRICE_TYPES = ["RETAIL", "WHOLESALE"] as const;
export const SALE_STATUSES = ["DRAFT", "COMPLETED", "VOIDED", "PARTIALLY_RETURNED", "RETURNED"] as const;
export const PAYMENT_STATUSES = ["UNPAID", "PARTIAL", "PAID"] as const;
export const PURCHASE_STATUSES = ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"] as const;
export const ADJUSTMENT_REASONS = ["COUNT_CORRECTION", "DAMAGED", "EXPIRED", "LOST", "FOUND", "OTHER"] as const;
export const RESTOCK_CONDITIONS = ["SELLABLE", "DAMAGED", "EXPIRED", "DISPOSED"] as const;
export const CASH_ACCOUNT_TYPES = ["CASH", "BANK", "DIGITAL_WALLET"] as const;
export const BATCH_STATUSES = ["ACTIVE", "DEPLETED", "EXPIRED", "QUARANTINED"] as const;
export const SHIFT_STATUSES = ["OPEN", "CLOSED"] as const;
export const SYNC_STATUSES = ["RECEIVED", "APPLIED", "CONFLICT", "REJECTED"] as const;
export const ONLINE_ORDER_STATUSES = ["PENDING", "CONFIRMED", "READY", "OUT_FOR_DELIVERY", "COMPLETED", "CANCELLED"] as const;
/** Orders the store still has to act on. */
export const OPEN_ONLINE_ORDER_STATUSES = ["PENDING", "CONFIRMED", "READY", "OUT_FOR_DELIVERY"] as const;
export const ONLINE_FULFILMENTS = ["PICKUP", "DELIVERY"] as const;
/** CASH: pay at pickup or to the driver. TRANSFER: bank / wallet transfer. ACCOUNT: add to the customer's store credit. */
export const ONLINE_PAYMENT_PREFERENCES = ["CASH", "TRANSFER", "ACCOUNT"] as const;
export const MOVEMENT_TYPES = [
  "OPENING",
  "PURCHASE_IN",
  "SALE_OUT",
  "SALE_RETURN_IN",
  "PURCHASE_RETURN_OUT",
  "DAMAGE_OUT",
  "EXPIRED_OUT",
  "ADJUSTMENT_IN",
  "ADJUSTMENT_OUT",
  "TRANSFER_IN",
  "TRANSFER_OUT",
] as const;
export const CASH_TRANSACTION_TYPES = [
  "OPENING",
  "SALE_PAYMENT",
  "SALE_CHANGE",
  "PURCHASE_PAYMENT",
  "EXPENSE",
  "CUSTOMER_REFUND",
  "OTHER_IN",
  "OTHER_OUT",
] as const;

export const DEFAULT_STORE_SETTINGS = {
  receiptFooter: "Thank you for shopping with us!",
  /** Default VAT for new products, as a fraction (0.1 = 10%). */
  defaultTaxRate: 0,
  /** Round KHR totals to this many riel (100 is common for cash). 1 = no rounding. */
  khrRounding: 100,
  /** Batches expiring within this many days show as "expiring soon". */
  expiryWarningDays: 30,
  lowStockAlerts: true,
  showUsdOnReceipt: true,
  allowCreditSales: true,
  /** Cashiers must open a till shift (with an opening float) before ringing up sales. */
  requireOpenShift: false,
  /** Online shop: customers browse, order for pickup or delivery, and see their account. */
  onlineShopEnabled: false,
  onlinePickup: true,
  onlineDelivery: true,
  /** Smallest order total accepted online, in riel. 0 = no minimum. */
  onlineMinOrderKhr: 0,
  /** Let signed-in customers with a credit limit put online orders on their account. */
  onlineAllowAccount: true,
  /** Show exact quantities in stock (otherwise just "in stock" / "low" / "sold out"). */
  onlineShowStockQuantity: false,
  /** Shown at the top of the shop, e.g. opening hours or the delivery area. */
  onlineNotice: "",
};

/** Permission keys checked by the API and used to show/hide UI. Format: `<module>.<action>`. */
export const PERMISSIONS = {
  DASHBOARD_VIEW: "dashboard.view",
  PRODUCTS_VIEW: "products.view",
  PRODUCTS_CREATE: "products.create",
  PRODUCTS_UPDATE: "products.update",
  PRODUCTS_DELETE: "products.delete",
  INVENTORY_VIEW: "inventory.view",
  INVENTORY_ADJUST: "inventory.adjust",
  PURCHASES_VIEW: "purchases.view",
  PURCHASES_CREATE: "purchases.create",
  PURCHASES_RECEIVE: "purchases.receive",
  PURCHASES_PAY: "purchases.pay",
  SALES_VIEW: "sales.view",
  SALES_CREATE: "sales.create",
  SALES_VOID: "sales.void",
  SALES_RETURN: "sales.return",
  CUSTOMERS_VIEW: "customers.view",
  CUSTOMERS_MANAGE: "customers.manage",
  CUSTOMERS_COLLECT: "customers.collect",
  SUPPLIERS_VIEW: "suppliers.view",
  SUPPLIERS_MANAGE: "suppliers.manage",
  EXPENSES_VIEW: "expenses.view",
  EXPENSES_MANAGE: "expenses.manage",
  FINANCE_VIEW: "finance.view",
  FINANCE_MANAGE: "finance.manage",
  REPORTS_VIEW: "reports.view",
  USERS_MANAGE: "users.manage",
  SETTINGS_MANAGE: "settings.manage",
  AUDIT_VIEW: "audit.view",
  ONLINE_ORDERS_MANAGE: "online_orders.manage",
  PROMOTIONS_MANAGE: "promotions.manage",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS = Object.values(PERMISSIONS) as Permission[];

/** Seeded into the `permissions` table and shown in the role editor. */
export const PERMISSION_INFO: Record<Permission, string> = {
  "dashboard.view": "View dashboard",
  "products.view": "View products",
  "products.create": "Create products",
  "products.update": "Update products, prices, categories, brands and units",
  "products.delete": "Deactivate or delete products",
  "inventory.view": "View stock, batches and movements",
  "inventory.adjust": "Post stock adjustments and write off damaged or expired stock",
  "purchases.view": "View purchase orders",
  "purchases.create": "Create and edit purchase orders",
  "purchases.receive": "Receive goods and return them to suppliers",
  "purchases.pay": "Record supplier payments",
  "sales.view": "View sales",
  "sales.create": "Ring up sales at the POS",
  "sales.void": "Void sales",
  "sales.return": "Process sales returns",
  "customers.view": "View customers",
  "customers.manage": "Create and edit customers and credit limits",
  "customers.collect": "Collect customer debt payments",
  "suppliers.view": "View suppliers",
  "suppliers.manage": "Create and edit suppliers",
  "expenses.view": "View expenses",
  "expenses.manage": "Record and void expenses",
  "finance.view": "View cash accounts and transactions",
  "finance.manage": "Record cash in/out and manage cash accounts",
  "reports.view": "View reports",
  "users.manage": "Manage users and roles",
  "settings.manage": "Manage store settings, exchange rates and payment methods",
  "audit.view": "View the audit log",
  "online_orders.manage": "Handle online shop orders and customers' online access",
  "promotions.manage": "Create and change promotions and coupon codes",
};

export const permissionModule = (permission: Permission) => permission.split(".")[0]!;

export const DEFAULT_ROLES: Record<"Admin" | "Manager" | "Cashier", { description: string; permissions: Permission[] }> = {
  Admin: {
    description: "Full system access, including users and settings",
    permissions: ALL_PERMISSIONS,
  },
  Manager: {
    description: "Runs store operations: catalog, stock, purchasing, money and reports",
    permissions: ALL_PERMISSIONS.filter((p) => p !== PERMISSIONS.USERS_MANAGE && p !== PERMISSIONS.SETTINGS_MANAGE),
  },
  Cashier: {
    description: "Point of sale, customer lookup and debt collection",
    permissions: [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.PRODUCTS_VIEW,
      PERMISSIONS.INVENTORY_VIEW,
      PERMISSIONS.SALES_VIEW,
      PERMISSIONS.SALES_CREATE,
      PERMISSIONS.CUSTOMERS_VIEW,
      PERMISSIONS.CUSTOMERS_MANAGE,
      PERMISSIONS.CUSTOMERS_COLLECT,
    ],
  },
};
