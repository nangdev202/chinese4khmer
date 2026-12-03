export declare const API_PREFIX = "/api";
export declare const APP_NAME = "Grocery Management";
export declare const AUTH_COOKIE = "gms_session";
/** Online-shop customers sign in separately from staff, with their own cookie. */
export declare const SHOP_COOKIE = "gms_shop";
export declare const DEFAULT_PAGE_SIZE = 20;
export declare const MAX_PAGE_SIZE = 100;
/** Base (accounting) currency. Every document also stores its value in KHR. */
export declare const BASE_CURRENCY = "KHR";
export declare const CURRENCIES: readonly ["KHR", "USD"];
export type CurrencyCode = (typeof CURRENCIES)[number];
export declare const PRICE_TYPES: readonly ["RETAIL", "WHOLESALE"];
export declare const SALE_STATUSES: readonly ["DRAFT", "COMPLETED", "VOIDED", "PARTIALLY_RETURNED", "RETURNED"];
export declare const PAYMENT_STATUSES: readonly ["UNPAID", "PARTIAL", "PAID"];
export declare const PURCHASE_STATUSES: readonly ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"];
export declare const ADJUSTMENT_REASONS: readonly ["COUNT_CORRECTION", "DAMAGED", "EXPIRED", "LOST", "FOUND", "OTHER"];
export declare const RESTOCK_CONDITIONS: readonly ["SELLABLE", "DAMAGED", "EXPIRED", "DISPOSED"];
export declare const CASH_ACCOUNT_TYPES: readonly ["CASH", "BANK", "DIGITAL_WALLET"];
export declare const BATCH_STATUSES: readonly ["ACTIVE", "DEPLETED", "EXPIRED", "QUARANTINED"];
export declare const SHIFT_STATUSES: readonly ["OPEN", "CLOSED"];
export declare const SYNC_STATUSES: readonly ["RECEIVED", "APPLIED", "CONFLICT", "REJECTED"];
export declare const ONLINE_ORDER_STATUSES: readonly ["PENDING", "CONFIRMED", "READY", "OUT_FOR_DELIVERY", "COMPLETED", "CANCELLED"];
/** Orders the store still has to act on. */
export declare const OPEN_ONLINE_ORDER_STATUSES: readonly ["PENDING", "CONFIRMED", "READY", "OUT_FOR_DELIVERY"];
export declare const ONLINE_FULFILMENTS: readonly ["PICKUP", "DELIVERY"];
/** CASH: pay at pickup or to the driver. TRANSFER: bank / wallet transfer. ACCOUNT: add to the customer's store credit. */
export declare const ONLINE_PAYMENT_PREFERENCES: readonly ["CASH", "TRANSFER", "ACCOUNT"];
export declare const MOVEMENT_TYPES: readonly ["OPENING", "PURCHASE_IN", "SALE_OUT", "SALE_RETURN_IN", "PURCHASE_RETURN_OUT", "DAMAGE_OUT", "EXPIRED_OUT", "ADJUSTMENT_IN", "ADJUSTMENT_OUT", "TRANSFER_IN", "TRANSFER_OUT"];
export declare const CASH_TRANSACTION_TYPES: readonly ["OPENING", "SALE_PAYMENT", "SALE_CHANGE", "PURCHASE_PAYMENT", "EXPENSE", "CUSTOMER_REFUND", "OTHER_IN", "OTHER_OUT"];
export declare const DEFAULT_STORE_SETTINGS: {
    receiptFooter: string;
    /** Default VAT for new products, as a fraction (0.1 = 10%). */
    defaultTaxRate: number;
    /** Round KHR totals to this many riel (100 is common for cash). 1 = no rounding. */
    khrRounding: number;
    /** Batches expiring within this many days show as "expiring soon". */
    expiryWarningDays: number;
    lowStockAlerts: boolean;
    showUsdOnReceipt: boolean;
    allowCreditSales: boolean;
    /** Cashiers must open a till shift (with an opening float) before ringing up sales. */
    requireOpenShift: boolean;
    /** Online shop: customers browse, order for pickup or delivery, and see their account. */
    onlineShopEnabled: boolean;
    onlinePickup: boolean;
    onlineDelivery: boolean;
    /** Smallest order total accepted online, in riel. 0 = no minimum. */
    onlineMinOrderKhr: number;
    /** Let signed-in customers with a credit limit put online orders on their account. */
    onlineAllowAccount: boolean;
    /** Show exact quantities in stock (otherwise just "in stock" / "low" / "sold out"). */
    onlineShowStockQuantity: boolean;
    /** Shown at the top of the shop, e.g. opening hours or the delivery area. */
    onlineNotice: string;
};
/** Permission keys checked by the API and used to show/hide UI. Format: `<module>.<action>`. */
export declare const PERMISSIONS: {
    readonly DASHBOARD_VIEW: "dashboard.view";
    readonly PRODUCTS_VIEW: "products.view";
    readonly PRODUCTS_CREATE: "products.create";
    readonly PRODUCTS_UPDATE: "products.update";
    readonly PRODUCTS_DELETE: "products.delete";
    readonly INVENTORY_VIEW: "inventory.view";
    readonly INVENTORY_ADJUST: "inventory.adjust";
    readonly PURCHASES_VIEW: "purchases.view";
    readonly PURCHASES_CREATE: "purchases.create";
    readonly PURCHASES_RECEIVE: "purchases.receive";
    readonly PURCHASES_PAY: "purchases.pay";
    readonly SALES_VIEW: "sales.view";
    readonly SALES_CREATE: "sales.create";
    readonly SALES_VOID: "sales.void";
    readonly SALES_RETURN: "sales.return";
    readonly CUSTOMERS_VIEW: "customers.view";
    readonly CUSTOMERS_MANAGE: "customers.manage";
    readonly CUSTOMERS_COLLECT: "customers.collect";
    readonly SUPPLIERS_VIEW: "suppliers.view";
    readonly SUPPLIERS_MANAGE: "suppliers.manage";
    readonly EXPENSES_VIEW: "expenses.view";
    readonly EXPENSES_MANAGE: "expenses.manage";
    readonly FINANCE_VIEW: "finance.view";
    readonly FINANCE_MANAGE: "finance.manage";
    readonly REPORTS_VIEW: "reports.view";
    readonly USERS_MANAGE: "users.manage";
    readonly SETTINGS_MANAGE: "settings.manage";
    readonly AUDIT_VIEW: "audit.view";
    readonly ONLINE_ORDERS_MANAGE: "online_orders.manage";
    readonly PROMOTIONS_MANAGE: "promotions.manage";
};
export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export declare const ALL_PERMISSIONS: Permission[];
/** Seeded into the `permissions` table and shown in the role editor. */
export declare const PERMISSION_INFO: Record<Permission, string>;
export declare const permissionModule: (permission: Permission) => string;
export declare const DEFAULT_ROLES: Record<"Admin" | "Manager" | "Cashier", {
    description: string;
    permissions: Permission[];
}>;
//# sourceMappingURL=index.d.ts.map