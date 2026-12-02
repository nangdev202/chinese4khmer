/** Admin API response shapes (mirror backend/src/repositories/* and services/adminService.ts). */
import type { PaymentMethod, StoreOrder } from './store'

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number }

export type OrderStatus = StoreOrder['status']

export type DashboardStats = {
  revenue: { today: number; last7Days: number; last30Days: number; allTime: number }
  orders: { total: number; today: number; paid: number; awaitingPayment: number; failed: number }
  customers: { total: number; new30Days: number }
  workload: { openTickets: number; pendingDeliveries: number; failedAlerts: number; paymentIssues: number }
  series: { day: string; orders: number; revenue: number }[]
  paymentMethods: { method: PaymentMethod | string; orders: number; revenue: number }[]
  topProducts: { productId: string; name: string; sold: number; revenue: number }[]
  recentOrders: StoreOrder[]
}

export type OrderLine = {
  id: string
  productId: string
  productName: string
  unitPrice: number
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
  sold: number
  updatedAt: string
}

export type ProductInput = Omit<AdminProduct, 'managedBy' | 'sold' | 'updatedAt'>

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
  khqr: { configured: boolean; merchantName?: string; currencies: string[]; checksPausedUntil?: string }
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

export type AdminPromotion = {
  id: string
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrderAmount?: number | null
  maxUses?: number | null
  currentUses: number
  isActive: boolean
  startsAt: string
  endsAt?: string | null
  createdAt: string
  updatedAt: string
}

export type StoreSettings = {
  announcementEnabled: boolean
  announcementEn: string
  announcementKm: string
  orderingEnabled: boolean
  orderingPausedMessage: string
  updatedAt?: string
}

export type AdminSearchResults = {
  orders: { id: string; name: string; email: string; total: number; status: string }[]
  customers: { id: string; name: string; email: string; isAdmin: boolean; status: string }[]
  products: { id: string; name: string; category: string; price: number; isActive: boolean }[]
  tickets: { id: string; subject: string; email: string; status: string }[]
}
