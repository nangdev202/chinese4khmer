import type {
  AdminOverview,
  CustomerOnlineAccess,
  MyDaySummary,
  OnlineOrder,
  OnlineOrderCounts,
  OnlineOrderStatus,
  ProfileInput,
  UserProfile,
  ApiResponse,
  AuditLogEntry,
  AuthUser,
  BulkPriceInput,
  CashShift,
  CashShiftDetail,
  CloseShiftInput,
  DailyReport,
  Device,
  OpenShiftInput,
  PriceHistoryEntry,
  ProductImportResult,
  ProductImportRow,
  ProfitLossReport,
  PurchasesReport,
  ShiftCashInput,
  Statement,
  SyncOperationEntry,
  UserSessionInfo,
  Brand,
  CashAccount,
  CashAccountType,
  CashTransaction,
  CashTransactionInput,
  Category,
  CategoryInput,
  Currency,
  CurrencyCode,
  Customer,
  CustomerInput,
  DashboardSummary,
  ExchangeRate,
  Expense,
  ExpenseCategory,
  ExpenseInput,
  FinanceSummary,
  InventoryMovement,
  InventoryReport,
  LoginInput,
  PaginatedResponse,
  PaymentInput,
  PaymentMethod,
  Permission,
  PriceType,
  Product,
  ProductInput,
  ProductLookup,
  PurchaseInput,
  PurchaseOrder,
  PurchaseReturnInput,
  ReceivablesReport,
  ReceiveInput,
  Role,
  RoleInput,
  Sale,
  SaleInput,
  SalesReport,
  SalesReturnInput,
  StockAdjustment,
  StockAdjustmentInput,
  StockBatch,
  StoreSettings,
  StoreSettingsInput,
  Supplier,
  SupplierInput,
  SyncResult,
  Unit,
  User,
  UserInput,
} from "@grocery/shared";
import { api, resource, type QueryParams } from "./api-client";

const data = <T,>(promise: Promise<ApiResponse<T>>) => promise.then((r) => r.data);

export const authApi = {
  me: () => data(api.get<ApiResponse<AuthUser | null>>("/auth/me")),
  login: (input: LoginInput) => data(api.post<ApiResponse<AuthUser>>("/auth/login", input)),
  logout: () => api.post<void>("/auth/logout"),
  logoutOthers: () => api.post<void>("/auth/logout-others"),
  changePassword: (input: { currentPassword: string; newPassword: string }) => api.post<void>("/auth/change-password", input),
  sessions: () => data(api.get<ApiResponse<UserSessionInfo[]>>("/auth/sessions")),
  revokeSession: (id: string) => api.delete(`/auth/sessions/${id}`),
  profile: () => data(api.get<ApiResponse<UserProfile>>("/auth/profile")),
  updateProfile: (input: ProfileInput) => data(api.patch<ApiResponse<UserProfile>>("/auth/profile", input)),
};

/** The signed-in staff member's own day (any role). */
export const myDayApi = { get: () => data(api.get<ApiResponse<MyDaySummary>>("/dashboard/me")) };

export const adminApi = {
  overview: () => data(api.get<ApiResponse<AdminOverview>>("/admin/overview")),
  revokeSession: (id: string) => api.delete(`/admin/sessions/${id}`),
};

export const onlineOrdersApi = {
  list: (query?: QueryParams) => api.get<PaginatedResponse<OnlineOrder>>("/online-orders", query),
  counts: () => data(api.get<ApiResponse<OnlineOrderCounts>>("/online-orders/counts")),
  get: (id: string) => data(api.get<ApiResponse<OnlineOrder>>(`/online-orders/${id}`)),
  setStatus: (id: string, status: Extract<OnlineOrderStatus, "CONFIRMED" | "READY" | "OUT_FOR_DELIVERY">) => data(api.post<ApiResponse<OnlineOrder>>(`/online-orders/${id}/status`, { status })),
  cancel: (id: string, reason: string) => data(api.post<ApiResponse<OnlineOrder>>(`/online-orders/${id}/cancel`, { reason })),
  complete: (id: string, input: { payments: PaymentInput[]; notes?: string | null }) => data(api.post<ApiResponse<OnlineOrder>>(`/online-orders/${id}/complete`, input)),
};

// ─── Catalog ─────────────────────────────────────────────────────────────────

export const categoriesApi = resource<Category, CategoryInput>("/categories");

export const brandsApi = {
  list: () => data(api.get<ApiResponse<Brand[]>>("/brands")),
  create: (input: { name: string; isActive?: boolean }) => data(api.post<ApiResponse<Brand>>("/brands", input)),
  update: (id: string, input: { name?: string; isActive?: boolean }) => data(api.patch<ApiResponse<Brand>>(`/brands/${id}`, input)),
  remove: (id: string) => api.delete(`/brands/${id}`),
};

export type UnitInput = { name: string; symbol: string; allowsDecimal?: boolean };
export const unitsApi = {
  list: () => data(api.get<ApiResponse<Unit[]>>("/units")),
  create: (input: UnitInput) => data(api.post<ApiResponse<Unit>>("/units", input)),
  update: (id: string, input: Partial<UnitInput>) => data(api.patch<ApiResponse<Unit>>(`/units/${id}`, input)),
  remove: (id: string) => api.delete(`/units/${id}`),
};

export const productsApi = {
  ...resource<Product, ProductInput>("/products"),
  /** Every sellable product with units, prices and stock, for the POS's local catalog. */
  catalog: () => data(api.get<ApiResponse<Product[]>>("/products/catalog")),
  lookup: (code: string) => data(api.get<ApiResponse<ProductLookup>>(`/products/lookup/${encodeURIComponent(code)}`)),
  prices: (id: string) => data(api.get<ApiResponse<PriceHistoryEntry[]>>(`/products/${id}/prices`)),
  bulkPrices: (input: BulkPriceInput & { dryRun?: boolean }) =>
    data(api.post<ApiResponse<{ dryRun: boolean; changed: number; items: { sku: string; name: string; unitSymbol: string; currencyCode: CurrencyCode; before: number; after: number }[] }>>("/products/bulk-prices", input)),
  import: (input: { rows: ProductImportRow[]; dryRun?: boolean; updateExisting?: boolean }) => data(api.post<ApiResponse<ProductImportResult>>("/products/import", input)),
};

// ─── Inventory ───────────────────────────────────────────────────────────────

export const inventoryApi = {
  batches: (query?: QueryParams) => api.get<PaginatedResponse<StockBatch>>("/inventory/batches", query),
  movements: (query?: QueryParams) => api.get<PaginatedResponse<InventoryMovement>>("/inventory/movements", query),
  adjustments: (query?: QueryParams) => api.get<PaginatedResponse<StockAdjustment>>("/inventory/adjustments", query),
  adjustment: (id: string) => data(api.get<ApiResponse<StockAdjustment>>(`/inventory/adjustments/${id}`)),
  adjust: (input: StockAdjustmentInput) => data(api.post<ApiResponse<StockAdjustment>>("/inventory/adjustments", input)),
  writeOffExpired: () => data(api.post<ApiResponse<StockAdjustment>>("/inventory/write-off-expired")),
  updateBatch: (id: string, input: { status?: "ACTIVE" | "QUARANTINED"; batchNo?: string | null; expiryDate?: string | null; reason: string }) =>
    data(api.patch<ApiResponse<StockBatch>>(`/inventory/batches/${id}`, input)),
};

// ─── Parties ─────────────────────────────────────────────────────────────────

export const suppliersApi = {
  ...resource<Supplier, SupplierInput>("/suppliers"),
  statement: (id: string, query?: QueryParams) => data(api.get<ApiResponse<Statement>>(`/suppliers/${id}/statement`, query)),
};

export const customersApi = {
  ...resource<Customer, CustomerInput>("/customers"),
  collect: (id: string, input: PaymentInput) =>
    data(api.post<ApiResponse<{ customer: Customer; allocations: { saleNo: string | null; amountKhr: number }[] }>>(`/customers/${id}/payments`, input)),
  statement: (id: string, query?: QueryParams) => data(api.get<ApiResponse<Statement>>(`/customers/${id}/statement`, query)),
  onlineAccess: (id: string) => data(api.get<ApiResponse<CustomerOnlineAccess>>(`/customers/${id}/online-access`)),
  setOnlineAccess: (id: string, input: { phone?: string; password?: string; isActive?: boolean }) => data(api.put<ApiResponse<CustomerOnlineAccess>>(`/customers/${id}/online-access`, input)),
};

// ─── Purchasing ──────────────────────────────────────────────────────────────

const po = (promise: Promise<ApiResponse<PurchaseOrder>>) => data(promise);
export const purchasesApi = {
  list: (query?: QueryParams) => api.get<PaginatedResponse<PurchaseOrder>>("/purchases", query),
  get: (id: string) => po(api.get(`/purchases/${id}`)),
  create: (input: PurchaseInput) => po(api.post("/purchases", input)),
  update: (id: string, input: PurchaseInput) => po(api.put(`/purchases/${id}`, input)),
  order: (id: string) => po(api.post(`/purchases/${id}/order`)),
  cancel: (id: string) => po(api.post(`/purchases/${id}/cancel`)),
  remove: (id: string) => api.delete(`/purchases/${id}`),
  receive: (id: string, input: ReceiveInput) => po(api.post(`/purchases/${id}/receive`, input)),
  receiveAll: (id: string) => po(api.post(`/purchases/${id}/receive-all`)),
  pay: (id: string, input: PaymentInput & { cashAccountId?: string | null }) => po(api.post(`/purchases/${id}/payments`, input)),
  returnGoods: (id: string, input: PurchaseReturnInput) => po(api.post(`/purchases/${id}/returns`, input)),
};

// ─── Sales ───────────────────────────────────────────────────────────────────

export type SaleQuote = {
  saleType: PriceType;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  rounding: number;
  usdRate: number | null;
  lines: { productUnitId: string; unitPrice: number; lineTotal: number }[];
};

export const salesApi = {
  list: (query?: QueryParams) => api.get<PaginatedResponse<Sale>>("/sales", query),
  get: (id: string) => data(api.get<ApiResponse<Sale>>(`/sales/${id}`)),
  quote: (input: Pick<SaleInput, "customerId" | "saleType" | "items" | "discount">) => data(api.post<ApiResponse<SaleQuote>>("/sales/quote", input)),
  create: (input: SaleInput) => data(api.post<ApiResponse<Sale>>("/sales", input)),
  pay: (id: string, input: PaymentInput) => data(api.post<ApiResponse<Sale>>(`/sales/${id}/payments`, input)),
  returnItems: (id: string, input: SalesReturnInput) => data(api.post<ApiResponse<Sale>>(`/sales/${id}/returns`, input)),
  void: (id: string, reason: string) => data(api.post<ApiResponse<Sale>>(`/sales/${id}/void`, { reason })),
  sync: (input: { deviceUuid: string; deviceName: string; operations: { clientOperationId: string; payload: SaleInput }[] }) =>
    data(api.post<ApiResponse<SyncResult[]>>("/sync/sales", input)),
};

// ─── Money ───────────────────────────────────────────────────────────────────

export const expensesApi = {
  list: (query?: QueryParams) => api.get<PaginatedResponse<Expense> & { meta: { totalKhr: number } }>("/expenses", query),
  create: (input: ExpenseInput) => data(api.post<ApiResponse<Expense>>("/expenses", input)),
  update: (id: string, input: { expenseCategoryId?: string; description?: string }) => data(api.patch<ApiResponse<Expense>>(`/expenses/${id}`, input)),
  void: (id: string, reason: string) => data(api.post<ApiResponse<Expense>>(`/expenses/${id}/void`, { reason })),
  categories: () => data(api.get<ApiResponse<ExpenseCategory[]>>("/expenses/categories")),
  createCategory: (input: { name: string; description?: string | null }) => data(api.post<ApiResponse<ExpenseCategory>>("/expenses/categories", input)),
  updateCategory: (id: string, input: { name?: string; description?: string | null; isActive?: boolean }) => data(api.patch<ApiResponse<ExpenseCategory>>(`/expenses/categories/${id}`, input)),
};

export const financeApi = {
  accounts: () => data(api.get<ApiResponse<CashAccount[]>>("/finance/accounts")),
  summary: (query: QueryParams) => data(api.get<ApiResponse<FinanceSummary>>("/finance/summary", query)),
  transactions: (query: QueryParams) => api.get<PaginatedResponse<CashTransaction>>("/finance/transactions", query),
  record: (input: CashTransactionInput) => data(api.post<ApiResponse<CashAccount[]>>("/finance/transactions", input)),
  transfer: (input: { fromAccountId: string; toAccountId: string; amount: number; description?: string }) => data(api.post<ApiResponse<CashAccount[]>>("/finance/transfers", input)),
};

export const reportsApi = {
  dashboard: () => data(api.get<ApiResponse<DashboardSummary>>("/dashboard")),
  sales: (query: QueryParams) => data(api.get<ApiResponse<SalesReport>>("/reports/sales", query)),
  inventory: () => data(api.get<ApiResponse<InventoryReport>>("/reports/inventory")),
  receivables: () => data(api.get<ApiResponse<ReceivablesReport>>("/reports/receivables")),
  profitLoss: (query: QueryParams) => data(api.get<ApiResponse<ProfitLossReport>>("/reports/profit-loss", query)),
  purchases: (query: QueryParams) => data(api.get<ApiResponse<PurchasesReport>>("/reports/purchases", query)),
  daily: (date?: string) => data(api.get<ApiResponse<DailyReport>>("/reports/daily", { date })),
};

export const shiftsApi = {
  list: (query?: QueryParams) => api.get<PaginatedResponse<CashShift>>("/shifts", query),
  current: () => data(api.get<ApiResponse<CashShiftDetail | null>>("/shifts/current")),
  get: (id: string) => data(api.get<ApiResponse<CashShiftDetail>>(`/shifts/${id}`)),
  open: (input: OpenShiftInput) => data(api.post<ApiResponse<CashShiftDetail>>("/shifts/open", input)),
  cash: (input: ShiftCashInput) => data(api.post<ApiResponse<CashShiftDetail>>("/shifts/current/cash", input)),
  close: (id: string, input: CloseShiftInput) => data(api.post<ApiResponse<CashShiftDetail>>(`/shifts/${id}/close`, input)),
};

// ─── Administration ──────────────────────────────────────────────────────────

export const usersApi = {
  ...resource<User, UserInput>("/users"),
  sessions: (id: string) => data(api.get<ApiResponse<UserSessionInfo[]>>(`/users/${id}/sessions`)),
  logoutEverywhere: (id: string) => data(api.post<ApiResponse<{ revoked: number }>>(`/users/${id}/logout`)),
};

export const devicesApi = {
  list: () => data(api.get<ApiResponse<Device[]>>("/devices")),
  update: (id: string, input: { name?: string; isActive?: boolean }) => data(api.patch<ApiResponse<{ id: string; name: string; isActive: boolean }>>(`/devices/${id}`, input)),
  syncOperations: (query?: QueryParams) => api.get<PaginatedResponse<SyncOperationEntry>>("/devices/sync-operations", query),
};

export const rolesApi = {
  list: () => data(api.get<ApiResponse<Role[]>>("/roles")),
  permissions: () => data(api.get<ApiResponse<{ key: Permission; module: string; description: string }[]>>("/roles/permissions")),
  create: (input: RoleInput) => data(api.post<ApiResponse<Role>>("/roles", input)),
  update: (id: string, input: Partial<RoleInput>) => data(api.patch<ApiResponse<Role>>(`/roles/${id}`, input)),
  remove: (id: string) => api.delete(`/roles/${id}`),
};

export const auditApi = {
  list: (query?: QueryParams) => api.get<PaginatedResponse<AuditLogEntry>>("/audit-logs", query),
};

export type PaymentMethodInput = { code: string; name: string; accountType: CashAccountType; isActive?: boolean };
export type CashAccountInput = { name: string; type: CashAccountType; currencyCode: CurrencyCode; isActive?: boolean };

export type SettingsUpdate = Pick<StoreSettingsInput, "storeName" | "storeCode" | "phone" | "email" | "address" | "timezone"> & Partial<StoreSettingsInput>;

export const settingsApi = {
  get: () => data(api.get<ApiResponse<StoreSettings>>("/settings")),
  /** Store details are required; other settings that are left out keep their value. */
  update: (input: SettingsUpdate) => data(api.put<ApiResponse<StoreSettings>>("/settings", input)),
  currencies: () => data(api.get<ApiResponse<Currency[]>>("/settings/currencies")),
  exchangeRates: () => data(api.get<ApiResponse<ExchangeRate[]>>("/settings/exchange-rates")),
  addExchangeRate: (input: { rate: number; source?: string }) => data(api.post<ApiResponse<ExchangeRate>>("/settings/exchange-rates", { from: "USD", ...input })),
  paymentMethods: () => data(api.get<ApiResponse<PaymentMethod[]>>("/settings/payment-methods")),
  createPaymentMethod: (input: PaymentMethodInput) => data(api.post<ApiResponse<PaymentMethod>>("/settings/payment-methods", input)),
  updatePaymentMethod: (id: string, input: Partial<PaymentMethodInput>) => data(api.patch<ApiResponse<PaymentMethod>>(`/settings/payment-methods/${id}`, input)),
  cashAccounts: (all = false) => data(api.get<ApiResponse<CashAccount[]>>("/settings/cash-accounts", { all: all || undefined })),
  createCashAccount: (input: CashAccountInput) => data(api.post<ApiResponse<CashAccount>>("/settings/cash-accounts", input)),
  updateCashAccount: (id: string, input: Partial<CashAccountInput>) => data(api.patch<ApiResponse<CashAccount>>(`/settings/cash-accounts/${id}`, input)),
};
