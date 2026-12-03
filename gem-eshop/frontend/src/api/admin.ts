import type { StoreOrder } from '../types/store'
import type {
  ActivityEvent,
  AdminNote,
  Promotion,
  PromotionInput,
  AdminSearchResults,
  PendingDelivery,
  StoreSettings,
  AdminOrderDetail,
  AdminProduct,
  AdminUser,
  DashboardStats,
  InventoryDetail,
  InventoryItem,
  InventorySummary,
  StockMode,
  Integrations,
  NotificationRecord,
  OrderEvent,
  Paged,
  ProductInput,
  SupportThread,
  SupportTicket,
  TicketStatus,
  Transaction,
  BalanceOverview,
  CustomersSummary,
  OrdersSummary,
  PaymentsSummary,
  SupportSummary,
  ReportGroup,
  SalesReport,
  Supplier,
  SupplierInput,
  Expense,
  ExpenseInput,
  ExpenseCategory,
} from '../types/admin'
import { apiRequest, apiUrl, jsonBody } from './client'
import type { CartQuote, WalletAccount } from '../types/store'
import type { KhqrPayment, PaymentStatus } from './payments'

export type PosItem = { productId: string; optionId?: string; playerId?: string }

export type Query = Record<string, string | number | undefined>

/** "?a=1&b=x" from the defined, non-empty values. */
function toQuery(query: Query = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const text = params.toString()
  return text ? `?${text}` : ''
}

const id = encodeURIComponent

/** /api/admin: administrator-only management API. */
export const adminApi = {
  dashboard(days = 30) {
    return apiRequest<DashboardStats>(`/admin/dashboard${toQuery({ days })}`)
  },
  /** Sales report for an inclusive date range (YYYY-MM-DD); the server picks the grouping when omitted. */
  async salesReport(query: { from: string; to: string; group?: ReportGroup }) {
    return (await apiRequest<{ report: SalesReport }>(`/admin/reports/sales${toQuery(query)}`)).report
  },
  /** POS: live prices for the register ticket. */
  async posQuote(items: PosItem[], promotionCode?: string, email?: string) {
    return (await apiRequest<{ quote: CartQuote }>('/admin/pos/quote', jsonBody('POST', { items, promotionCode, email }))).quote
  },
  /** POS: ring up a counter sale. Cash is paid immediately; KHQR waits for the scan. */
  posSell(sale: { items: PosItem[]; paymentMethod: 'cash' | 'khqr'; promotionCode?: string; name?: string; email?: string; cashReceived?: number }) {
    return apiRequest<{ order: StoreOrder; cashReceived?: number; change?: number }>('/admin/pos/sales', jsonBody('POST', sale))
  },
  posKhqr(orderId: string, currency: 'USD' | 'KHR' = 'USD') {
    return apiRequest<KhqrPayment>(`/admin/pos/orders/${id(orderId)}/khqr`, jsonBody('POST', { currency }))
  },
  /** `now`: ask Bakong right away (cashier pressed "Check now"); otherwise only read the order. */
  posCheck(orderId: string, now = false) {
    return apiRequest<PaymentStatus>(`/admin/pos/orders/${id(orderId)}/check`, jsonBody('POST', now ? { now } : {}))
  },
  balances() {
    return apiRequest<BalanceOverview>('/admin/balances')
  },
  integrations() {
    return apiRequest<Integrations>('/admin/integrations')
  },
  suppliers(q?: string) {
    return apiRequest<{ items: Supplier[] }>(`/admin/suppliers${toQuery({ q })}`)
  },
  createSupplier(input: SupplierInput) {
    return apiRequest<{ supplier: Supplier }>('/admin/suppliers', jsonBody('POST', input))
  },
  updateSupplier(id: number, input: SupplierInput) {
    return apiRequest<{ supplier: Supplier }>(`/admin/suppliers/${id}`, jsonBody('PUT', input))
  },
  expenseCategories() {
    return apiRequest<{ items: ExpenseCategory[] }>('/admin/expense-categories')
  },
  expenses(query?: { from?: string; to?: string }) {
    return apiRequest<{ items: Expense[] }>(`/admin/expenses${toQuery(query)}`)
  },
  createExpense(input: ExpenseInput) {
    return apiRequest<{ expense: Expense }>('/admin/expenses', jsonBody('POST', input))
  },

  // Orders
  orders(query?: Query) {
    return apiRequest<Paged<StoreOrder> & { summary?: OrdersSummary }>(`/admin/orders${toQuery(query)}`)
  },
  order(orderId: string) {
    return apiRequest<AdminOrderDetail>(`/admin/orders/${id(orderId)}`)
  },
  async updateOrderStatus(orderId: string, status: StoreOrder['status'], note?: string) {
    const { order } = await apiRequest<{ order: StoreOrder }>(
      `/admin/orders/${id(orderId)}/status`,
      jsonBody('PATCH', { status, note }),
    )
    return order
  },
  async orderEvents(orderId: string) {
    return (await apiRequest<{ events: OrderEvent[] }>(`/admin/orders/${id(orderId)}/events`)).events
  },
  deliverItem(orderId: string, itemId: string, delivery: { status: 'Pending' | 'Delivered'; data?: string }) {
    return apiRequest<AdminOrderDetail>(
      `/admin/orders/${id(orderId)}/items/${id(itemId)}/delivery`,
      jsonBody('PUT', delivery),
    )
  },

  // Products
  products(query?: Query) {
    return apiRequest<Paged<AdminProduct>>(`/admin/products${toQuery(query)}`)
  },
  async categories() {
    return (await apiRequest<{ categories: { name: string; products: number }[] }>('/admin/categories')).categories
  },
  async createProduct(product: ProductInput) {
    return (await apiRequest<{ product: AdminProduct }>('/admin/products', jsonBody('POST', product))).product
  },
  async updateProduct(productId: string, changes: Partial<ProductInput>) {
    return (await apiRequest<{ product: AdminProduct }>(`/admin/products/${id(productId)}`, jsonBody('PATCH', changes))).product
  },
  setProductsActive(ids: string[], isActive: boolean) {
    return apiRequest<{ updated: number }>('/admin/products/bulk', jsonBody('POST', { ids, isActive }))
  },
  async createCategory(name: string) {
    return (await apiRequest<{ categories: { name: string; products: number }[] }>('/admin/categories', jsonBody('POST', { name }))).categories
  },

  // Inventory
  inventory(query?: Query) {
    return apiRequest<Paged<InventoryItem> & { summary: InventorySummary }>(`/admin/inventory${toQuery(query)}`)
  },
  inventoryDetail(productId: string) {
    return apiRequest<InventoryDetail>(`/admin/inventory/${id(productId)}`)
  },
  configureStock(productId: string, settings: { stockMode?: StockMode; lowStockThreshold?: number }) {
    return apiRequest<InventoryDetail>(`/admin/inventory/${id(productId)}`, jsonBody('PATCH', settings))
  },
  adjustStock(productId: string, change: { mode: 'add' | 'remove' | 'set'; quantity: number; note?: string }) {
    return apiRequest<InventoryDetail>(`/admin/inventory/${id(productId)}/adjustments`, jsonBody('POST', change))
  },
  addCodes(productId: string, codes: string, note?: string) {
    return apiRequest<{ added: number; duplicates: number; detail: InventoryDetail }>(
      `/admin/inventory/${id(productId)}/codes`,
      jsonBody('POST', { codes, note }),
    )
  },
  voidCode(productId: string, codeId: string) {
    return apiRequest<InventoryDetail>(`/admin/inventory/${id(productId)}/codes/${id(codeId)}`, { method: 'DELETE' })
  },

  // Users
  users(query?: Query) {
    return apiRequest<Paged<AdminUser> & { summary?: CustomersSummary }>(`/admin/users${toQuery(query)}`)
  },
  user(userId: string) {
    return apiRequest<{ user: AdminUser; orders: StoreOrder[]; wallet: WalletAccount }>(`/admin/users/${id(userId)}`)
  },
  updateUser(userId: string, changes: { isAdmin?: boolean; status?: AdminUser['status'] }) {
    return apiRequest<{ user: AdminUser; orders: StoreOrder[]; wallet: WalletAccount }>(`/admin/users/${id(userId)}`, jsonBody('PATCH', changes))
  },
  adjustWallet(userId: string, adjustment: { amount: number; description: string; requestId: string }) {
    return apiRequest<{ user: AdminUser; orders: StoreOrder[]; wallet: WalletAccount }>(
      `/admin/users/${id(userId)}/wallet-adjustments`,
      jsonBody('POST', adjustment),
    )
  },

  // Support
  tickets(query?: Query) {
    return apiRequest<Paged<SupportTicket> & { summary?: SupportSummary }>(`/admin/tickets${toQuery(query)}`)
  },
  ticket(ticketId: string) {
    return apiRequest<SupportThread>(`/admin/tickets/${id(ticketId)}`)
  },
  replyTicket(ticketId: string, body: string, close = false) {
    return apiRequest<SupportThread>(`/admin/tickets/${id(ticketId)}/replies`, jsonBody('POST', { body, close }))
  },
  setTicketStatus(ticketId: string, status: TicketStatus) {
    return apiRequest<SupportThread>(`/admin/tickets/${id(ticketId)}`, jsonBody('PATCH', { status }))
  },

  // Payments & alerts
  payments(query?: Query) {
    return apiRequest<Paged<Transaction> & { summary?: PaymentsSummary }>(`/admin/payments${toQuery(query)}`)
  },
  notifications(query?: Query) {
    return apiRequest<Paged<NotificationRecord> & { counts: Record<string, number> }>(`/admin/notifications${toQuery(query)}`)
  },
  async retryNotification(notificationId: string) {
    await apiRequest(`/admin/notifications/${id(notificationId)}/retry`, { method: 'POST' })
  },
  async sendTestAlert() {
    await apiRequest('/admin/notifications/test', { method: 'POST' })
  },

  // Operations
  search(q: string) {
    return apiRequest<AdminSearchResults>(`/admin/search${toQuery({ q })}`)
  },
  fulfillment(query?: Query) {
    return apiRequest<Paged<PendingDelivery>>(`/admin/fulfillment${toQuery(query)}`)
  },
  activity(query?: Query) {
    return apiRequest<Paged<ActivityEvent>>(`/admin/activity${toQuery(query)}`)
  },

  // Internal notes
  async notes(entityType: 'order' | 'user', entityId: string) {
    return (await apiRequest<{ notes: AdminNote[] }>(`/admin/notes${toQuery({ entityType, entityId })}`)).notes
  },
  async addNote(entityType: 'order' | 'user', entityId: string, body: string) {
    return (await apiRequest<{ notes: AdminNote[] }>('/admin/notes', jsonBody('POST', { entityType, entityId, body }))).notes
  },
  async deleteNote(noteId: string) {
    await apiRequest(`/admin/notes/${id(noteId)}`, { method: 'DELETE' })
  },

  // Store settings
  storeSettings() {
    return apiRequest<StoreSettings>('/admin/settings/store')
  },
  updateStoreSettings(changes: Partial<StoreSettings>) {
    return apiRequest<StoreSettings>('/admin/settings/store', jsonBody('PUT', changes))
  },

  // Promotions (automatic sales and coupon codes)
  async promotions(query?: Query) {
    return (await apiRequest<{ promotions: Promotion[] }>(`/admin/promotions${toQuery(query)}`)).promotions
  },
  async promotion(promotionId: string) {
    return (await apiRequest<{ promotion: Promotion }>(`/admin/promotions/${encodeURIComponent(promotionId)}`)).promotion
  },
  async createPromotion(input: PromotionInput) {
    return (await apiRequest<{ promotion: Promotion }>('/admin/promotions', jsonBody('POST', input))).promotion
  },
  async updatePromotion(promotionId: string, input: PromotionInput) {
    return (await apiRequest<{ promotion: Promotion }>(`/admin/promotions/${encodeURIComponent(promotionId)}`, jsonBody('PUT', input))).promotion
  },
  async setPromotionActive(promotionId: string, isActive: boolean) {
    return (await apiRequest<{ promotion: Promotion }>(`/admin/promotions/${encodeURIComponent(promotionId)}/active`, jsonBody('PATCH', { isActive }))).promotion
  },
  async deletePromotion(promotionId: string) {
    await apiRequest(`/admin/promotions/${encodeURIComponent(promotionId)}`, { method: 'DELETE' })
  },

  /** Download URL for a CSV export with the same filters as the list. */
  exportUrl(kind: 'orders' | 'payments' | 'customers', query?: Query) {
    return apiUrl(`/admin/export/${kind}.csv${toQuery(query)}`)
  },
}
