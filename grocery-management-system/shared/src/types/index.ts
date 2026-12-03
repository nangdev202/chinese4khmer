import type { Permission } from "../constants/index.js";

// ─── Envelopes ───────────────────────────────────────────────────────────────

export type ApiResponse<T> = { data: T };

export type PaginationMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type PaginatedResponse<T> = { data: T[]; meta: PaginationMeta };

export type ApiErrorDetail = { path: (string | number)[]; message: string };

export type ApiError = {
  error: { code: string; message: string; details?: ApiErrorDetail[] };
};

export type HealthStatus = { status: "ok"; timestamp: string };

export type ReadinessStatus = {
  status: "ready" | "unavailable";
  database: "up" | "down";
  timestamp: string;
};

/** Money and quantities are serialized as numbers; dates as ISO strings. */
type Timestamps = { createdAt: string; updatedAt: string };

// ─── Access ──────────────────────────────────────────────────────────────────

export type Role = Timestamps & {
  id: string;
  name: string;
  description: string | null;
  permissions: Permission[];
  userCount: number;
};

export type RoleInput = { name: string; description?: string | null; permissions: Permission[] };

export type User = Timestamps & {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  lastLoginAt: string | null;
  role: { id: string; name: string };
};

export type UserInput = {
  email: string;
  firstName: string;
  lastName: string;
  roleId: string;
  isActive?: boolean;
  password?: string;
};

export type AuthUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  permissions: Permission[];
};

export type LoginInput = { email: string; password: string };
export type ChangePasswordInput = { currentPassword: string; newPassword: string };

// ─── Catalog ─────────────────────────────────────────────────────────────────

export type Category = Timestamps & {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  productCount: number;
};

export type CategoryInput = { name: string; description?: string | null; isActive?: boolean };

export type Unit = {
  id: string;
  name: string;
  shortName: string;
  allowsDecimal: boolean;
  productCount: number;
  createdAt: string;
};

export type UnitInput = { name: string; shortName: string; allowsDecimal?: boolean };

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

export type Product = Timestamps & {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  description: string | null;
  costPrice: number;
  salePrice: number;
  taxRate: number;
  stockQuantity: number;
  reorderLevel: number;
  isActive: boolean;
  stockStatus: StockStatus;
  category: { id: string; name: string };
  unit: { id: string; name: string; shortName: string; allowsDecimal: boolean };
};

export type ProductInput = {
  sku: string;
  barcode?: string | null;
  name: string;
  description?: string | null;
  costPrice: number;
  salePrice: number;
  taxRate?: number;
  reorderLevel?: number;
  isActive?: boolean;
  categoryId: string;
  unitId: string;
  /** Only on create: records an opening-stock adjustment. */
  openingStock?: number;
};

// ─── Parties ─────────────────────────────────────────────────────────────────

export type Supplier = Timestamps & {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  purchaseCount: number;
};

export type SupplierInput = {
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  isActive?: boolean;
};

export type Customer = Timestamps & {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  saleCount: number;
  totalSpent: number;
};

export type CustomerInput = {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
};

// ─── Stock ───────────────────────────────────────────────────────────────────

export type StockMovementType = "PURCHASE" | "SALE" | "SALE_RETURN" | "PURCHASE_RETURN" | "ADJUSTMENT" | "DAMAGE";

export type InventoryMovement = {
  id: string;
  type: StockMovementType;
  quantity: number;
  balanceAfter: number;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  createdAt: string;
  product: { id: string; name: string; sku: string; unit: string };
  user: { id: string; name: string } | null;
};

export type StockAdjustmentInput = {
  productId: string;
  type: "ADJUSTMENT" | "DAMAGE";
  /** For ADJUSTMENT: signed change. For DAMAGE: positive amount written off. */
  quantity: number;
  note?: string | null;
};

// ─── Purchases ───────────────────────────────────────────────────────────────

export type PurchaseStatus = "DRAFT" | "ORDERED" | "RECEIVED" | "CANCELLED";

export type PurchaseItem = {
  id: string;
  quantity: number;
  unitCost: number;
  total: number;
  product: { id: string; name: string; sku: string; unit: string };
};

export type Purchase = Timestamps & {
  id: string;
  reference: string;
  status: PurchaseStatus;
  subtotal: number;
  tax: number;
  total: number;
  note: string | null;
  orderedAt: string | null;
  receivedAt: string | null;
  supplier: { id: string; name: string };
  createdBy: { id: string; name: string } | null;
  itemCount: number;
  items?: PurchaseItem[];
};

export type PurchaseInput = {
  supplierId: string;
  tax?: number;
  note?: string | null;
  items: { productId: string; quantity: number; unitCost: number }[];
};

// ─── Sales ───────────────────────────────────────────────────────────────────

export type SaleStatus = "COMPLETED" | "REFUNDED" | "VOIDED";
export type PaymentMethod = "CASH" | "CARD" | "MOBILE" | "OTHER";

export type SaleItem = {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
  total: number;
  product: { id: string; sku: string; unit: string };
};

export type Sale = Timestamps & {
  id: string;
  reference: string;
  status: SaleStatus;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  amountPaid: number;
  changeDue: number;
  note: string | null;
  soldAt: string;
  refundedAt: string | null;
  refundReason: string | null;
  customer: { id: string; name: string } | null;
  cashier: { id: string; name: string } | null;
  itemCount: number;
  items?: SaleItem[];
};

export type SaleInput = {
  customerId?: string | null;
  paymentMethod: PaymentMethod;
  /** Order-level discount amount applied before tax. */
  discount?: number;
  amountPaid: number;
  note?: string | null;
  items: { productId: string; quantity: number; discount?: number }[];
};

// ─── Money ───────────────────────────────────────────────────────────────────

export type Expense = Timestamps & {
  id: string;
  description: string;
  category: string;
  amount: number;
  spentAt: string;
  user: { id: string; name: string } | null;
};

export type ExpenseInput = { description: string; category: string; amount: number; spentAt?: string };

export type TransactionType = "INCOME" | "EXPENSE";

export type FinanceTransaction = {
  id: string;
  type: TransactionType;
  description: string;
  amount: number;
  sourceType: string | null;
  sourceId: string | null;
  occurredAt: string;
};

export type FinanceSummary = {
  income: number;
  expense: number;
  net: number;
  byDay: { date: string; income: number; expense: number }[];
};

// ─── Reports & dashboard ─────────────────────────────────────────────────────

export type DateRange = { from: string; to: string };

export type SalesReport = {
  range: DateRange;
  totals: { revenue: number; cost: number; grossProfit: number; marginPct: number; orders: number; averageOrder: number; tax: number; discount: number; refunds: number };
  byDay: { date: string; revenue: number; orders: number; grossProfit: number }[];
  topProducts: { productId: string; name: string; quantity: number; revenue: number; grossProfit: number }[];
  byCategory: { categoryId: string; name: string; revenue: number; quantity: number }[];
  byPaymentMethod: { method: PaymentMethod; revenue: number; orders: number }[];
};

export type InventoryReport = {
  totals: { products: number; units: number; costValue: number; retailValue: number; lowStock: number; outOfStock: number };
  byCategory: { categoryId: string; name: string; products: number; costValue: number; retailValue: number }[];
};

export type DashboardSummary = {
  today: { revenue: number; orders: number; averageOrder: number };
  yesterday: { revenue: number; orders: number };
  month: { revenue: number; expenses: number; grossProfit: number };
  lastMonth: { revenue: number };
  stock: { products: number; lowStock: number; outOfStock: number };
  salesByDay: { date: string; revenue: number; orders: number }[];
  lowStockProducts: (Pick<Product, "id" | "name" | "sku" | "stockQuantity" | "reorderLevel" | "stockStatus"> & { category: string; unit: string })[];
  recentSales: Sale[];
};

// ─── Settings ────────────────────────────────────────────────────────────────

export type StoreSettings = {
  storeName: string;
  address: string;
  phone: string;
  email: string;
  currency: string;
  /** BCP 47 locale used for money and date formatting, e.g. "en-US". */
  locale: string;
  receiptFooter: string;
  lowStockAlerts: boolean;
};
