/** Admin API response shapes (mirror backend/src/repositories/* and services/adminService.ts). */
import type { PaymentMethod, StoreOrder, WalletAccount } from './store'

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number }

export type OrderStatus = StoreOrder['status']

export type DashboardStats = {
  revenue: { today: number; last7Days: number; last30Days: number; allTime: number }
  orders: { total: number; today: number; paid: number; awaitingPayment: number; failed: number }
  customers: { total: number; new30Days: number }
  workload: { openTickets: number; pendingDeliveries: number; failedAlerts: number; paymentIssues: number }
  /** Totals for the selected range and the same-length window before it. */
  period?: {
    days: number
    revenue: number
    previousRevenue: number
    paidOrders: number
    previousPaidOrders: number
    orders: number
    newCustomers: number
    previousNewCustomers: number
  }
  series: { day: string; orders: number; revenue: number }[]
  paymentMethods: { method: PaymentMethod | string; orders: number; revenue: number }[]
  topProducts: { productId: string; name: string; sold: number; revenue: number }[]
  recentOrders: StoreOrder[]
  inventory?: InventorySummary
}

export type BalanceOverview = {
  sales: { amount: number; currency: 'USD' }
  providers: {
    stripe:
      | { status: 'available'; currencies: { currency: string; available: number; pending: number }[] }
      | { status: 'unconfigured' | 'unavailable'; currencies: []; message?: string }
    bakong: { status: 'unsupported'; message: string }
    telegram: { status: 'unsupported'; message: string }
  }
}

export type OrderLine = {
  id: string
  productId: string
  productName: string
  unitPrice: number
  /** Price before an automatic sale (only when higher than unitPrice). */
  listPrice?: number
  playerId?: string
  delivery: { status: 'Pending' | 'Delivered'; data?: string; deliveredAt?: string }
}

export type OrderEvent = {
  id: string
  type: string
  fromStatus?: string
  toStatus?: string
  paymentMethod?: string
  amount?: number
  currency?: string
  source?: string
  actorUserId?: string
  message?: string
  metadata?: Record<string, unknown>
  createdAt: string
}

export type Transaction = {
  id: string
  orderId: string
  provider: string
  method: string
  amount: number
  currency: string
  exchangeRate?: number
  status: string
  reference?: string
  providerRef?: string
  providerTxnId?: string
  fromAccountId?: string
  failureReason?: string
  expiresAt?: string
  paidAt?: string
  lastCheckedAt?: string
  createdAt: string
  customerName?: string
  customerEmail?: string
}

export type AdminUser = {
  id: string
  name: string
  email: string
  isAdmin: boolean
  status: 'active' | 'suspended'
  telegramLinked: boolean
  hasPassword: boolean
  orderCount: number
  paidTotal: number
  lastOrderAt?: string
  lastLoginAt?: string
  createdAt: string
}

export type AdminUserDetail = { user: AdminUser; orders: StoreOrder[]; wallet: WalletAccount }

export type AdminOrderDetail = {
  order: StoreOrder & { userId: string }
  items: OrderLine[]
  payments: Transaction[]
  events: OrderEvent[]
  customer?: AdminUser
}

export type AdminProduct = {
  id: string
  name: string
  category: string
  price: number
  priceLabel: string
  badge?: string
  art: string
  image: string
  symbol: string
  detail: string
  sourceUrl?: string
  isActive: boolean
  managedBy: 'seed' | 'admin'
  stockMode: StockMode
  stock: number
  stockLevel: StockLevel
  sold: number
  updatedAt: string
}

export type ProductInput = Omit<AdminProduct, 'managedBy' | 'sold' | 'updatedAt' | 'stockMode' | 'stock' | 'stockLevel'>

/** unlimited = not tracked; count = a number you maintain; codes = a pool of codes delivered automatically. */
export type StockMode = 'unlimited' | 'count' | 'codes'
export type StockLevel = 'unlimited' | 'ok' | 'low' | 'out'

export type InventoryItem = {
  id: string
  name: string
  category: string
  isActive: boolean
  stockMode: StockMode
  stock: number
  lowStockThreshold: number
  level: StockLevel
  sold30d: number
  updatedAt: string
}

export type InventorySummary = { tracked: number; low: number; out: number }

export type OrdersSummary = { total: number; awaiting: number; paid: number; failed: number; today: number; paidValue: number }
export type PaymentsSummary = {
  total: number; pending: number; paid: number; failed: number; expired: number
  confirmed30d: number
  /** Paid ÷ (paid + failed + expired); null before any attempt settles. */
  successRate: number | null
}
export type CustomersSummary = { total: number; new30Days: number; admins: number; suspended: number; buyers: number }
export type SupportSummary = { total: number; open: number; answered: number; closed: number }

export type Supplier = {
  id: number
  name: string
  contactName?: string
  phone?: string
  email?: string
  address?: string
  status: 'active' | 'inactive'
  purchaseCount: number
  outstanding: number
  createdAt: string
  updatedAt: string
}

export type SupplierInput = {
  name: string
  contactName?: string
  phone?: string
  email?: string
  address?: string
  status: 'active' | 'inactive'
}

export type ExpenseCategory = { id: number; name: string }

export type Expense = {
  id: number
  categoryId: number
  categoryName: string
  amount: number
  currency: 'USD' | 'KHR'
  exchangeRate: number
  description: string
  expenseDate: string
  paymentMethod: string
  reference?: string
  createdByName?: string
  createdAt: string
}

export type ExpenseInput = {
  categoryId: number
  amount: number
  currency: 'USD' | 'KHR'
  exchangeRate: number
  description: string
  expenseDate: string
  paymentMethod: 'cash' | 'bank' | 'card' | 'other'
  reference?: string
}

export type StockMovement = {
  id: string
  delta: number
  stockAfter: number
  reason: string
  orderId?: string
  actorName?: string
  note?: string
  createdAt: string
}

export type ProductCode = {
  id: string
  preview: string
  status: 'available' | 'delivered' | 'void'
  orderId?: string
  createdAt: string
  usedAt?: string
}

export type InventoryDetail = {
  item: InventoryItem
  movements: StockMovement[]
  codes: ProductCode[]
  codeCounts: Partial<Record<ProductCode['status'], number>>
}

export type TicketStatus = 'Open' | 'Answered' | 'Closed'

export type SupportTicket = {
  id: string
  userId?: string
  orderId?: string
  name: string
  email: string
  subject: string
  status: TicketStatus
  replies: number
  createdAt: string
  updatedAt: string
  lastReplyAt?: string
}

export type SupportMessage = {
  id: string
  author: 'customer' | 'staff'
  authorName: string
  body: string
  createdAt: string
}

export type SupportThread = { ticket: SupportTicket; messages: SupportMessage[] }

export type NotificationRecord = {
  id: string
  channel: string
  recipient: string
  orderId?: string
  eventType?: string
  body: string
  status: 'Pending' | 'Sent' | 'Failed'
  attempts: number
  lastError?: string
  nextAttemptAt?: string
  sentAt?: string
  createdAt: string
}

export type Integrations = {
  khqr: {
    configured: boolean
    merchantName?: string
    currencies: string[]
    checksPausedUntil?: string
    /** Today's Bakong API requests (Cambodia day) and pacing. */
    checks?: { day: string; used: number; limit: number; paced: number; headroom: number; reserve: number; exhausted: boolean; resetsAt: string; intervalSeconds: number | null }
    checker?: {
      batchLookup: 'available' | 'unavailable' | 'unknown'
      pausedUntil?: string
      pauseReason?: string
      requests: BakongRequestLog[]
    }
  }
  card: { configured: boolean; webhook: boolean }
  telegram: { configured: boolean; currency: string; updates: string }
  alerts: {
    configured: boolean
    botConfigured: boolean
    adminChatConfigured: boolean
    events: { type: string; enabled: boolean }[]
  }
}

export type PendingDelivery = {
  lineId: string
  orderId: string
  productId: string
  productName: string
  unitPrice: number
  playerId?: string
  draft?: string
  customerName: string
  customerEmail: string
  paymentMethod?: string
  paidAt?: string
}

export type ActivityEvent = OrderEvent & { orderId: string; customerName: string; customerEmail: string; actorName?: string }

export type AdminNote = { id: string; body: string; authorId?: string; authorName: string; createdAt: string }

export type PromotionKind = 'automatic' | 'code'
export type PromotionScope = 'all' | 'category' | 'product'
export type DiscountType = 'percentage' | 'fixed'

export type Promotion = {
  id: string
  name: string
  /** automatic = sale without a code; code = coupon entered at checkout. */
  kind: PromotionKind
  code?: string
  type: DiscountType
  value: number
  scope: PromotionScope
  /** Category names (scope category) or product ids (scope product). */
  targets: string[]
  minOrderAmount?: number
  maxUses?: number
  maxUsesPerCustomer?: number
  uses: number
  discountGiven: number
  isActive: boolean
  startsAt: string
  endsAt?: string
  createdAt: string
  updatedAt: string
}

export type PromotionInput = {
  name: string
  kind: PromotionKind
  code?: string | null
  type: DiscountType
  value: number
  scope: PromotionScope
  targets: string[]
  minOrderAmount?: number | null
  maxUses?: number | null
  maxUsesPerCustomer?: number | null
  isActive: boolean
  startsAt?: string | null
  endsAt?: string | null
}

export type StoreSettings = {
  announcementEnabled: boolean
  announcementEn: string
  announcementKm: string
  orderingEnabled: boolean
  orderingPausedMessage: string
  methodKhqr: boolean
  methodCard: boolean
  methodTelegram: boolean
  methodWallet: boolean
  updatedAt?: string
}

export type AdminSearchResults = {
  orders: { id: string; name: string; email: string; total: number; status: string }[]
  customers: { id: string; name: string; email: string; isAdmin: boolean; status: string }[]
  products: { id: string; name: string; category: string; price: number; isActive: boolean }[]
  tickets: { id: string; subject: string; email: string; status: string }[]
}

export type ReportGroup = 'day' | 'week' | 'month'

/** Headline figures for one report window. Paid orders count on the day they were paid. */
export type ReportTotals = {
  /** Item prices before any sale or code (paid orders). */
  grossSales: number
  saleDiscounts: number
  codeDiscounts: number
  discounts: number
  refunds: number
  /** Paid totals less USD refunds. */
  netSales: number
  orders: number
  paidOrders: number
  awaitingOrders: number
  failedOrders: number
  averageOrder: number
  itemsSold: number
  customers: number
  newCustomers: number
  walletTopups: number
  walletTopupAmount: number
}

export type SalesReport = {
  from: string
  to: string
  group: ReportGroup
  previous: { from: string; to: string; totals: ReportTotals }
  totals: ReportTotals
  series: { period: string; orders: number; paidOrders: number; netSales: number; discounts: number; itemsSold: number }[]
  paymentMethods: { method: string; orders: number; netSales: number }[]
  categories: { category: string; itemsSold: number; sales: number }[]
  products: { productId: string; name: string; category: string; itemsSold: number; sales: number }[]
  promotions: { id: string; name: string; code?: string; kind: string; uses: number; discount: number }[]
  hours: { hour: number; paidOrders: number; netSales: number }[]
  transactions: {
    id: string; at: string; name: string; email: string; status: StoreOrder['status']; method: string
    itemCount: number; total: number; discount: number; promotionCode?: string; refunded: number
  }[]
  transactionsTruncated: boolean
  generatedAt: string
}

/** One Bakong API request: why it was sent and what came back. */
export type BakongRequestLog = {
  id: string
  /** priority: a person asked · essential: after-expiry check · scheduled: background */
  kind: 'priority' | 'essential' | 'scheduled' | string
  endpoint: string
  qrCount: number
  outcome: 'ok' | 'error' | 'unsupported' | 'quota' | 'token'
  httpStatus?: number
  message?: string
  orderIds?: string
  createdAt: string
}
