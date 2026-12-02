import type { StoreOrder } from '../types/store'
import type {
  ActivityEvent,
  AdminNote,
  AdminPromotion,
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
} from '../types/admin'
import { apiRequest, apiUrl, jsonBody } from './client'
import type { WalletAccount } from '../types/store'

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
  balances() {
    return apiRequest<BalanceOverview>('/admin/balances')
  },
  integrations() {
    return apiRequest<Integrations>('/admin/integrations')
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
  adjustWallet(userId: string, adjustment: { amount: number; description: string }) {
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

  // Promotions
  promotions(query?: Query) {
    return apiRequest<{ promotions: AdminPromotion[] }>(`/admin/promotions${toQuery(query)}`)
  },
  promotion(code: string) {
    return apiRequest<AdminPromotion>(`/admin/promotions/${code}`)
  },
  async createPromotion(code: string, input: { type: 'percentage' | 'fixed'; value: number; minOrderAmount?: number; maxUses?: number; isActive?: boolean }) {
    return (await apiRequest<{ promotion: AdminPromotion }>('/admin/promotions', jsonBody('POST', { code, ...input }))).promotion
  },
  async updatePromotion(code: string, changes: Partial<{ type: 'percentage' | 'fixed'; value: number; minOrderAmount?: number; maxUses?: number; isActive?: boolean }>) {
    return (await apiRequest<{ promotion: AdminPromotion }>(`/admin/promotions/${code}`, jsonBody('PATCH', changes))).promotion
  },
  async deletePromotion(code: string) {
    await apiRequest(`/admin/promotions/${code}`, { method: 'DELETE' })
  },

  /** Download URL for a CSV export with the same filters as the list. */
  exportUrl(kind: 'orders' | 'payments' | 'customers', query?: Query) {
    return apiUrl(`/admin/export/${kind}.csv${toQuery(query)}`)
  },
}
