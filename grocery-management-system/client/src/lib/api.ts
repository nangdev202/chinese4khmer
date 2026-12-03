import type {
  ApiResponse,
  AuthUser,
  Category,
  CategoryInput,
  ChangePasswordInput,
  Customer,
  CustomerInput,
  DashboardSummary,
  Expense,
  ExpenseInput,
  FinanceSummary,
  FinanceTransaction,
  InventoryMovement,
  InventoryReport,
  LoginInput,
  PaginatedResponse,
  Product,
  ProductInput,
  Purchase,
  PurchaseInput,
  Role,
  RoleInput,
  Sale,
  SaleInput,
  SalesReport,
  StockAdjustmentInput,
  StoreSettings,
  Supplier,
  SupplierInput,
  Unit,
  UnitInput,
  User,
  UserInput,
} from "@grocery/shared";
import { api, resource, type QueryParams } from "./api-client";

const data = <T,>(promise: Promise<ApiResponse<T>>) => promise.then((r) => r.data);

export const authApi = {
  me: () => data(api.get<ApiResponse<AuthUser>>("/auth/me")),
  login: (input: LoginInput) => data(api.post<ApiResponse<AuthUser>>("/auth/login", input)),
  logout: () => api.post<void>("/auth/logout"),
  changePassword: (input: ChangePasswordInput) => api.post<void>("/auth/change-password", input),
};

export const categoriesApi = resource<Category, CategoryInput>("/categories");
export const productsApi = {
  ...resource<Product, ProductInput>("/products"),
  lookup: (code: string) => data(api.get<ApiResponse<Product>>(`/products/lookup/${encodeURIComponent(code)}`)),
};
export const suppliersApi = resource<Supplier, SupplierInput>("/suppliers");
export const customersApi = resource<Customer, CustomerInput>("/customers");
export const usersApi = resource<User, UserInput>("/users");

export const unitsApi = {
  list: () => data(api.get<ApiResponse<Unit[]>>("/units")),
  create: (input: UnitInput) => data(api.post<ApiResponse<Unit>>("/units", input)),
  update: (id: string, input: Partial<UnitInput>) => data(api.patch<ApiResponse<Unit>>(`/units/${id}`, input)),
  remove: (id: string) => api.delete(`/units/${id}`),
};

export const rolesApi = {
  list: () => data(api.get<ApiResponse<Role[]>>("/roles")),
  create: (input: RoleInput) => data(api.post<ApiResponse<Role>>("/roles", input)),
  update: (id: string, input: Partial<RoleInput>) => data(api.patch<ApiResponse<Role>>(`/roles/${id}`, input)),
  remove: (id: string) => api.delete(`/roles/${id}`),
};

export const inventoryApi = {
  movements: (query?: QueryParams) => api.get<PaginatedResponse<InventoryMovement>>("/inventory/movements", query),
  adjust: (input: StockAdjustmentInput) => data(api.post<ApiResponse<InventoryMovement>>("/inventory/adjustments", input)),
};

export const purchasesApi = {
  list: (query?: QueryParams) => api.get<PaginatedResponse<Purchase>>("/purchases", query),
  get: (id: string) => data(api.get<ApiResponse<Purchase>>(`/purchases/${id}`)),
  create: (input: PurchaseInput) => data(api.post<ApiResponse<Purchase>>("/purchases", input)),
  update: (id: string, input: PurchaseInput) => data(api.put<ApiResponse<Purchase>>(`/purchases/${id}`, input)),
  order: (id: string) => data(api.post<ApiResponse<Purchase>>(`/purchases/${id}/order`)),
  receive: (id: string, updateCostPrices: boolean) => data(api.post<ApiResponse<Purchase>>(`/purchases/${id}/receive`, { updateCostPrices })),
  cancel: (id: string) => data(api.post<ApiResponse<Purchase>>(`/purchases/${id}/cancel`)),
  remove: (id: string) => api.delete(`/purchases/${id}`),
};

export const salesApi = {
  list: (query?: QueryParams) => api.get<PaginatedResponse<Sale>>("/sales", query),
  get: (id: string) => data(api.get<ApiResponse<Sale>>(`/sales/${id}`)),
  create: (input: SaleInput) => data(api.post<ApiResponse<Sale>>("/sales", input)),
  refund: (id: string, reason: string) => data(api.post<ApiResponse<Sale>>(`/sales/${id}/refund`, { reason })),
};

export const expensesApi = {
  ...resource<Expense, ExpenseInput>("/expenses"),
  list: (query?: QueryParams) => api.get<PaginatedResponse<Expense> & { meta: { totalAmount: number } }>("/expenses", query),
};

export const financeApi = {
  summary: (query: QueryParams) => data(api.get<ApiResponse<FinanceSummary>>("/finance/summary", query)),
  transactions: (query: QueryParams) => api.get<PaginatedResponse<FinanceTransaction>>("/finance/transactions", query),
};

export const reportsApi = {
  dashboard: () => data(api.get<ApiResponse<DashboardSummary>>("/dashboard")),
  sales: (query: QueryParams) => data(api.get<ApiResponse<SalesReport>>("/reports/sales", query)),
  inventory: () => data(api.get<ApiResponse<InventoryReport>>("/reports/inventory")),
};

export const settingsApi = {
  get: () => data(api.get<ApiResponse<StoreSettings>>("/settings")),
  update: (input: Partial<StoreSettings>) => data(api.put<ApiResponse<StoreSettings>>("/settings", input)),
};
