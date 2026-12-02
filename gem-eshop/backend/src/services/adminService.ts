import { env } from '../config/env.js'
import { HttpError } from '../errors/httpError.js'
import { notificationRepository } from '../repositories/notificationRepository.js'
import { productAdminRepository, type ProductInput } from '../repositories/productAdminRepository.js'
import { statsRepository } from '../repositories/statsRepository.js'
import { transactionRepository } from '../repositories/transactionRepository.js'
import { userRepository, type UserStatus } from '../repositories/userRepository.js'
import { adminNoteRepository, type NoteEntity } from '../repositories/adminNoteRepository.js'
import { orderEventRepository } from '../repositories/orderEventRepository.js'
import { orderRepository } from '../repositories/orderRepository.js'
import { supportTicketRepository } from '../repositories/supportTicketRepository.js'
import { ALERT_EVENT_TYPES, alertEnabled } from './notifications/alertMessages.js'
import { adminAlertsConfigured, queueAdminAlert } from './notifications/adminAlerts.js'
import { kickNotifications } from './notifications/notificationDispatcher.js'
import { bakongChecksResumeAt } from './payments/bakongClient.js'
import { khqrPayments } from './payments/khqrPayments.js'
import { stripePayments } from './payments/stripePayments.js'
import { telegramPayments } from './payments/telegramPayments.js'
import type { PageRequest } from '../utils/validation.js'
import { inventoryRepository, type StockMode } from '../repositories/inventoryRepository.js'
import { promotionRepository } from '../repositories/promotionRepository.js'
import { walletRepository } from '../repositories/walletRepository.js'

export type { AdminPromotion } from '../repositories/promotionRepository.js'

/** Admin panel features that are not order-specific: dashboard, catalog, users, payments, alerts. */
export const adminService = {
  async dashboard(days: number) {
    const [stats, recent, inventory] = await Promise.all([
      statsRepository.dashboard(days),
      orderRepository.search({ page: 1, pageSize: 6 }),
      inventoryRepository.summary(),
    ])
    return { ...stats, recentOrders: recent.items, inventory }
  },

  async balances() {
    const [sales, stripe] = await Promise.all([
      statsRepository.salesBalance(),
      stripePayments.balance(),
    ])
    return {
      sales,
      providers: {
        stripe,
        bakong: { status: 'unsupported' as const, message: 'A provider balance endpoint is not available.' },
        telegram: { status: 'unsupported' as const, message: 'A provider balance endpoint is not available.' },
      },
    }
  },

  /** Which integrations are configured (never returns secrets). */
  integrations() {
    const resumeAt = bakongChecksResumeAt()
    return {
      khqr: {
        configured: khqrPayments.isConfigured(),
        merchantName: env.BAKONG_MERCHANT_NAME || undefined,
        currencies: env.BAKONG_PAYMENT_CURRENCIES,
        checksPausedUntil: resumeAt?.toISOString(),
      },
      card: { configured: stripePayments.isConfigured(), webhook: Boolean(env.STRIPE_WEBHOOK_SECRET) },
      telegram: {
        configured: telegramPayments.isConfigured(),
        currency: telegramPayments.publicConfig().currency,
        updates: env.TELEGRAM_BOT_UPDATES,
      },
      alerts: {
        configured: adminAlertsConfigured(),
        botConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
        adminChatConfigured: Boolean(env.TELEGRAM_ADMIN_CHAT_ID),
        events: ALERT_EVENT_TYPES.map((type) => ({ type, enabled: alertEnabled(type) })),
      },
    }
  },

  // --- Catalog ---------------------------------------------------------------
  products: productAdminRepository.search,
  categories: productAdminRepository.categories,

  async product(id: string) {
    const product = await productAdminRepository.findById(id)
    if (!product) throw new HttpError(404, 'Product not found')
    return product
  },

  async createProduct(id: string, input: ProductInput) {
    if (await productAdminRepository.findById(id)) throw new HttpError(409, 'A product with this ID already exists')
    if (!await productAdminRepository.create(id, input)) throw new HttpError(400, `Unknown category: ${input.category}`)
    return this.product(id)
  },

  async updateProduct(id: string, input: Partial<ProductInput>) {
    if (input.category !== undefined && !(await productAdminRepository.categories()).some(({ name }) => name === input.category)) {
      throw new HttpError(400, `Unknown category: ${input.category}`)
    }
    if (!await productAdminRepository.update(id, input)) throw new HttpError(404, 'Product not found')
    return this.product(id)
  },

  async createCategory(name: string) {
    if (!await productAdminRepository.createCategory(name)) throw new HttpError(409, 'A category with this name already exists')
    return productAdminRepository.categories()
  },

  async setProductsActive(ids: string[], isActive: boolean) {
    return { updated: await productAdminRepository.setActive(ids, isActive) }
  },

  // --- Inventory -------------------------------------------------------------
  inventory: inventoryRepository.search,
  inventorySummary: inventoryRepository.summary,

  async inventoryDetail(productId: string) {
    const detail = await inventoryRepository.detail(productId)
    if (!detail) throw new HttpError(404, 'Product not found')
    return detail
  },

  async configureStock(productId: string, settings: { stockMode?: StockMode; lowStockThreshold?: number }, actorUserId: string) {
    await inventoryRepository.configure(productId, settings, actorUserId)
    return this.inventoryDetail(productId)
  },

  async adjustStock(productId: string, change: { mode: 'add' | 'remove' | 'set'; quantity: number; note?: string }, actorUserId: string) {
    await inventoryRepository.adjust(productId, change, actorUserId)
    return this.inventoryDetail(productId)
  },

  async addCodes(productId: string, codes: string[], actorUserId: string, note?: string) {
    const result = await inventoryRepository.addCodes(productId, codes, actorUserId, note)
    return { ...result, detail: await this.inventoryDetail(productId) }
  },

  async voidCode(productId: string, codeId: string, actorUserId: string) {
    await inventoryRepository.voidCode(productId, codeId, actorUserId)
    return this.inventoryDetail(productId)
  },

  // --- Users -----------------------------------------------------------------
  users: userRepository.search,

  async user(id: string) {
    const user = await userRepository.findAdminView(id)
    if (!user) throw new HttpError(404, 'User not found')
    const [orders, wallet] = await Promise.all([
      orderRepository.search({ userId: id, page: 1, pageSize: 10 }),
      walletRepository.account(id),
    ])
    return { user, orders: orders.items, wallet }
  },

  async adjustWallet(id: string, actorUserId: string, amount: number, description: string) {
    const user = await userRepository.findAdminView(id)
    if (!user) throw new HttpError(404, 'User not found')
    const wallet = await walletRepository.adjust(id, actorUserId, amount, description)
    return { user, orders: (await orderRepository.search({ userId: id, page: 1, pageSize: 10 })).items, wallet }
  },

  /** Grants/revokes admin or suspends a user. Admins cannot lock themselves out or remove the last admin. */
  async updateUser(id: string, actorUserId: string, changes: { isAdmin?: boolean; status?: UserStatus }) {
    const user = await userRepository.findAdminView(id)
    if (!user) throw new HttpError(404, 'User not found')
    if (id === actorUserId && (changes.isAdmin === false || changes.status === 'suspended')) {
      throw new HttpError(400, 'You cannot remove your own admin access or suspend yourself')
    }
    const losesAdmin = user.isAdmin && user.status === 'active' && (changes.isAdmin === false || changes.status === 'suspended')
    if (losesAdmin && await userRepository.countAdmins() <= 1) {
      throw new HttpError(400, 'At least one active administrator is required')
    }
    await userRepository.updateAccess(id, changes)
    return this.user(id)
  },

  // --- Payments & alerts -----------------------------------------------------
  payments(filter: PageRequest & { status?: string; provider?: string; q?: string }) {
    return transactionRepository.search(filter)
  },

  async notifications(filter: PageRequest & { status?: string }) {
    const [page, counts] = await Promise.all([notificationRepository.search(filter), notificationRepository.countByStatus()])
    return { ...page, counts }
  },

  async retryNotification(id: string) {
    if (!await notificationRepository.retry(id)) throw new HttpError(404, 'Notification not found or already sent')
    kickNotifications()
  },

  async sendTestAlert(actorName: string) {
    if (!adminAlertsConfigured()) {
      throw new HttpError(400, 'Set TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID in backend/.env first')
    }
    await queueAdminAlert('test', `🔔 <b>Test alert</b>\nSent from the GEMCambo admin panel by ${actorName.replace(/[<>&]/g, '')}.`, { force: true })
  },

  // --- Operations ------------------------------------------------------------
  fulfillment: orderRepository.pendingDeliveries,
  activity: orderEventRepository.search,

  /** Up to 5 matches per kind for the ⌘K search. */
  async search(q: string) {
    const page = { page: 1, pageSize: 5 }
    const [orders, customers, products, tickets] = await Promise.all([
      orderRepository.search({ ...page, q }),
      userRepository.search({ ...page, q }),
      productAdminRepository.search({ ...page, q }),
      supportTicketRepository.search({ ...page, q }),
    ])
    return {
      orders: orders.items.map(({ id, name, email, total, status }) => ({ id, name, email, total, status })),
      customers: customers.items.map(({ id, name, email, isAdmin, status }) => ({ id, name, email, isAdmin, status })),
      products: products.items.map(({ id, name, category, price, isActive }) => ({ id, name, category, price, isActive })),
      tickets: tickets.items.map(({ id, subject, email, status }) => ({ id, subject, email, status })),
    }
  },

  // --- Internal notes --------------------------------------------------------
  notes(entityType: NoteEntity, entityId: string) {
    return adminNoteRepository.list(entityType, entityId)
  },

  async addNote(entityType: NoteEntity, entityId: string, authorId: string, body: string) {
    const exists = entityType === 'order'
      ? Boolean(await orderRepository.findById(entityId))
      : Boolean(await userRepository.findAdminView(entityId))
    if (!exists) throw new HttpError(404, `${entityType === 'order' ? 'Order' : 'User'} not found`)
    await adminNoteRepository.create(entityType, entityId, authorId, body)
    return adminNoteRepository.list(entityType, entityId)
  },

  async deleteNote(id: string, authorId: string) {
    if (!await adminNoteRepository.remove(id, authorId)) throw new HttpError(404, 'Note not found, or written by another admin')
  },

  // --- Promotions ---
  async listPromotions(filter: { q?: string; isActive?: boolean }) {
    return await promotionRepository.search(filter)
  },

  async promotion(code: string) {
    const promotion = await promotionRepository.findByCode(code)
    if (!promotion) throw new HttpError(404, 'Promotion not found')
    return promotion
  },

  async createPromotion(code: string, input: { type: 'percentage' | 'fixed'; value: number; minOrderAmount?: number | null; maxUses?: number | null; isActive?: boolean }) {
    return await promotionRepository.create(code, input)
  },

  async updatePromotion(code: string, input: { code?: string; type?: 'percentage' | 'fixed'; value?: number; minOrderAmount?: number | null; maxUses?: number | null; isActive?: boolean }) {
    const promotion = await promotionRepository.update(code, input)
    if (!promotion) throw new HttpError(404, 'Promotion not found')
    return promotion
  },

  async deletePromotion(code: string) {
    if (!await promotionRepository.delete(code)) throw new HttpError(404, 'Promotion not found')
  }
}
