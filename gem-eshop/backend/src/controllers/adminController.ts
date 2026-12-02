import type { Request, Response } from 'express'
import { z } from 'zod'
import { adminService } from '../services/adminService.js'
import { authService } from '../services/authService.js'
import { orderService } from '../services/orderService.js'
import { storeSettings } from '../services/storeSettings.js'
import { statsRepository } from '../repositories/statsRepository.js'
import { supportService } from '../services/supportService.js'
import { HttpError } from '../errors/httpError.js'
import { sendCsv } from '../utils/csv.js'
import { idSchema, pageQuery, searchText } from '../utils/validation.js'

const orderStatus = z.enum(['Awaiting payment', 'Paid', 'Failed'])
const orderPaymentMethod = z.enum(['khqr', 'card', 'telegram', 'wallet'])
const ticketStatus = z.enum(['Open', 'Answered', 'Closed'])
const emptyToUndefined = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional())

const productId = z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,99}$/, 'Use lowercase letters, numbers and dashes (2-100 characters)')
const productFields = z.object({
  name: z.string().trim().min(1).max(255),
  category: z.string().trim().min(1).max(50),
  price: z.coerce.number().min(0).max(100_000).transform((value) => Math.round(value * 100) / 100),
  priceLabel: z.string().trim().min(1).max(100),
  badge: z.string().trim().max(100).nullish().transform((value) => value || null),
  art: z.string().trim().regex(/^art-[a-z0-9-]+$/, 'Invalid art ID'),
  image: z.string().trim().min(1).max(255).regex(/^(\/|https:\/\/)/, 'Use a /path or an https:// URL'),
  symbol: z.string().trim().min(1).max(32),
  detail: z.string().trim().min(1).max(5000),
  sourceUrl: z.string().trim().max(2048).nullish().transform((value) => value || null)
    .refine((value) => value === null || /^https?:\/\//.test(value), 'Source URL must start with http(s)://'),
  isActive: z.boolean().default(true),
})

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional().or(z.literal('').transform(() => undefined))
const orderFilter = pageQuery.extend({
  status: emptyToUndefined(orderStatus),
  method: emptyToUndefined(orderPaymentMethod),
  q: searchText,
  from: day,
  to: day,
})
const noteTarget = z.object({ entityType: z.enum(['order', 'user']), entityId: idSchema })
/** CSV exports are capped so one click cannot dump an unbounded table. */
const EXPORT_LIMIT = 10_000
const stamp = () => new Date().toISOString().slice(0, 10)

function actor(res: Response) {
  return res.locals.user!.userId
}

export const adminController = {
  async dashboard(req: Request, res: Response) {
    const { days } = z.object({ days: z.coerce.number().int().min(7).max(90).default(30) }).parse(req.query)
    res.json(await adminService.dashboard(days))
  },

  async balances(_req: Request, res: Response) {
    res.json(await adminService.balances())
  },

  integrations(_req: Request, res: Response) {
    res.json(adminService.integrations())
  },

  // --- Orders ----------------------------------------------------------------
  async listOrders(req: Request, res: Response) {
    const filter = orderFilter.parse(req.query)
    const [page, summary] = await Promise.all([orderService.search(filter), statsRepository.ordersSummary()])
    // `orders` kept for older clients.
    res.json({ ...page, orders: page.items, summary })
  },

  async orderDetail(req: Request, res: Response) {
    res.json(await orderService.adminDetail(idSchema.parse(req.params.orderId)))
  },

  async updateOrderStatus(req: Request, res: Response) {
    const body = z.object({ status: orderStatus, note: z.string().trim().max(300).optional() }).parse(req.body)
    const orderId = idSchema.parse(req.params.orderId)
    const order = await orderService.setAdminStatus(orderId, body.status, actor(res), body.note || undefined)
    res.json({ order })
  },

  async orderEvents(req: Request, res: Response) {
    res.json({ events: await orderService.events(idSchema.parse(req.params.orderId)) })
  },

  async deliverItem(req: Request, res: Response) {
    const body = z.object({
      status: z.enum(['Pending', 'Delivered']),
      data: z.string().trim().max(5000).optional().transform((value) => value || undefined),
    }).parse(req.body)
    res.json(await orderService.deliver(idSchema.parse(req.params.orderId), idSchema.parse(req.params.itemId), body, actor(res)))
  },

  // --- Products --------------------------------------------------------------
  async listProducts(req: Request, res: Response) {
    const filter = pageQuery.extend({
      q: searchText,
      category: searchText,
      status: emptyToUndefined(z.enum(['active', 'hidden'])),
      pageSize: z.coerce.number().int().min(1).max(200).default(50),
    }).parse(req.query)
    res.json(await adminService.products(filter))
  },

  async categories(_req: Request, res: Response) {
    res.json({ categories: await adminService.categories() })
  },

  async createProduct(req: Request, res: Response) {
    const body = productFields.extend({ id: productId }).parse(req.body)
    const { id, ...input } = body
    res.status(201).json({ product: await adminService.createProduct(id, input) })
  },

  async updateProduct(req: Request, res: Response) {
    const input = productFields.partial().parse(req.body)
    res.json({ product: await adminService.updateProduct(productId.parse(req.params.productId), input) })
  },

  async createCategory(req: Request, res: Response) {
    const { name } = z.object({ name: z.string().trim().min(2).max(50) }).parse(req.body)
    res.status(201).json({ categories: await adminService.createCategory(name) })
  },

  async bulkProducts(req: Request, res: Response) {
    const { ids, isActive } = z.object({ ids: z.array(productId).min(1).max(200), isActive: z.boolean() }).parse(req.body)
    res.json(await adminService.setProductsActive(ids, isActive))
  },

  // --- Inventory -------------------------------------------------------------
  async inventory(req: Request, res: Response) {
    const filter = pageQuery.extend({
      q: searchText,
      category: searchText,
      level: emptyToUndefined(z.enum(['tracked', 'unlimited', 'low', 'out', 'attention'])),
    }).parse(req.query)
    const [page, summary] = await Promise.all([adminService.inventory(filter), adminService.inventorySummary()])
    res.json({ ...page, summary })
  },

  async inventoryDetail(req: Request, res: Response) {
    res.json(await adminService.inventoryDetail(productId.parse(req.params.productId)))
  },

  async configureStock(req: Request, res: Response) {
    const settings = z.object({
      stockMode: z.enum(['unlimited', 'count', 'codes']).optional(),
      lowStockThreshold: z.coerce.number().int().min(0).max(100_000).optional(),
    }).parse(req.body)
    res.json(await adminService.configureStock(productId.parse(req.params.productId), settings, actor(res)))
  },

  async adjustStock(req: Request, res: Response) {
    const change = z.object({
      mode: z.enum(['add', 'remove', 'set']),
      quantity: z.coerce.number().int().min(0).max(1_000_000),
      note: z.string().trim().max(300).optional(),
    }).refine((value) => value.mode === 'set' || value.quantity > 0, 'Quantity must be at least 1').parse(req.body)
    res.json(await adminService.adjustStock(productId.parse(req.params.productId), change, actor(res)))
  },

  async addCodes(req: Request, res: Response) {
    const { codes, note } = z.object({
      codes: z.string().max(500_000),
      note: z.string().trim().max(300).optional(),
    }).parse(req.body)
    // One code per line; blank lines and surrounding spaces are ignored, duplicates in the paste collapse.
    const list = [...new Set(codes.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))]
    if (!list.length) throw new HttpError(400, 'Paste at least one code (one per line)')
    if (list.length > 5000) throw new HttpError(400, 'Add at most 5,000 codes at a time')
    if (list.some((code) => code.length > 2000)) throw new HttpError(400, 'Each code must be under 2,000 characters')
    res.status(201).json(await adminService.addCodes(productId.parse(req.params.productId), list, actor(res), note || undefined))
  },

  async voidCode(req: Request, res: Response) {
    res.json(await adminService.voidCode(productId.parse(req.params.productId), idSchema.parse(req.params.codeId), actor(res)))
  },

  // --- Users -----------------------------------------------------------------
  async listUsers(req: Request, res: Response) {
    const filter = pageQuery.extend({
      q: searchText,
      role: emptyToUndefined(z.enum(['admin', 'customer'])),
      status: emptyToUndefined(z.enum(['active', 'suspended'])),
    }).parse(req.query)
    const [page, summary] = await Promise.all([adminService.users(filter), statsRepository.customersSummary()])
    res.json({ ...page, summary })
  },

  async userDetail(req: Request, res: Response) {
    res.json(await adminService.user(idSchema.parse(req.params.userId)))
  },

  async updateUser(req: Request, res: Response) {
    const changes = z.object({
      isAdmin: z.boolean().optional(),
      status: z.enum(['active', 'suspended']).optional(),
    }).parse(req.body)
    res.json(await adminService.updateUser(idSchema.parse(req.params.userId), actor(res), changes))
  },

  async adjustWallet(req: Request, res: Response) {
    const body = z.object({
      amount: z.number().min(-1_000_000).max(1_000_000)
        .refine((value) => value !== 0 && Math.round(value * 100) === value * 100, 'Use a non-zero amount in whole cents'),
      description: z.string().trim().min(3).max(255),
    }).parse(req.body)
    res.json(await adminService.adjustWallet(idSchema.parse(req.params.userId), actor(res), body.amount, body.description))
  },

  // --- Support ---------------------------------------------------------------
  async listTickets(req: Request, res: Response) {
    const filter = pageQuery.extend({ status: emptyToUndefined(ticketStatus), q: searchText }).parse(req.query)
    const [page, summary] = await Promise.all([supportService.search(filter), statsRepository.supportSummary()])
    res.json({ ...page, summary })
  },

  async ticketDetail(req: Request, res: Response) {
    res.json(await supportService.thread(idSchema.parse(req.params.ticketId)))
  },

  async replyTicket(req: Request, res: Response) {
    const { body, close } = z.object({ body: z.string().trim().min(1).max(5000), close: z.boolean().optional() }).parse(req.body)
    const ticketId = idSchema.parse(req.params.ticketId)
    const thread = await supportService.staffReply(ticketId, actor(res), body)
    res.json(close ? await supportService.setStatus(ticketId, 'Closed') : thread)
  },

  async updateTicket(req: Request, res: Response) {
    const { status } = z.object({ status: ticketStatus }).parse(req.body)
    res.json(await supportService.setStatus(idSchema.parse(req.params.ticketId), status))
  },

  // --- Payments & alerts -----------------------------------------------------
  async listPayments(req: Request, res: Response) {
    const filter = pageQuery.extend({
      status: emptyToUndefined(z.enum(['Pending', 'Paid', 'Failed', 'Expired'])),
      provider: emptyToUndefined(z.enum(['Bakong', 'Stripe', 'Telegram'])),
      q: searchText,
    }).parse(req.query)
    const [page, summary] = await Promise.all([adminService.payments(filter), statsRepository.paymentsSummary()])
    res.json({ ...page, summary })
  },

  async listNotifications(req: Request, res: Response) {
    const filter = pageQuery.extend({ status: emptyToUndefined(z.enum(['Pending', 'Sent', 'Failed'])) }).parse(req.query)
    res.json(await adminService.notifications(filter))
  },

  async retryNotification(req: Request, res: Response) {
    await adminService.retryNotification(idSchema.parse(req.params.notificationId))
    res.json({ ok: true })
  },

  async testAlert(_req: Request, res: Response) {
    const user = await authService.getCurrentUser(actor(res))
    await adminService.sendTestAlert(user.name)
    res.json({ ok: true })
  },

  // --- Operations ------------------------------------------------------------
  async fulfillment(req: Request, res: Response) {
    const filter = pageQuery.extend({ q: searchText, productId: searchText, pageSize: z.coerce.number().int().min(1).max(100).default(30) }).parse(req.query)
    res.json(await adminService.fulfillment(filter))
  },

  async activity(req: Request, res: Response) {
    const filter = pageQuery.extend({
      type: z.string().trim().regex(/^[a-z_.]*$/).max(50).optional().transform((value) => value || undefined),
      source: emptyToUndefined(z.enum(['customer', 'admin', 'system', 'reconciler', 'stripe', 'telegram', 'bakong'])),
      q: searchText,
      pageSize: z.coerce.number().int().min(1).max(100).default(40),
    }).parse(req.query)
    res.json(await adminService.activity(filter))
  },

  async search(req: Request, res: Response) {
    const { q } = z.object({ q: z.string().trim().min(1).max(100) }).parse(req.query)
    res.json(await adminService.search(q))
  },

  // --- Notes -----------------------------------------------------------------
  async listNotes(req: Request, res: Response) {
    const { entityType, entityId } = noteTarget.parse(req.query)
    res.json({ notes: await adminService.notes(entityType, entityId) })
  },

  async addNote(req: Request, res: Response) {
    const { entityType, entityId, body } = noteTarget.extend({ body: z.string().trim().min(1).max(2000) }).parse(req.body)
    res.status(201).json({ notes: await adminService.addNote(entityType, entityId, actor(res), body) })
  },

  async deleteNote(req: Request, res: Response) {
    await adminService.deleteNote(idSchema.parse(req.params.noteId), actor(res))
    res.status(204).end()
  },

  // --- Store settings --------------------------------------------------------
  async storeSettings(_req: Request, res: Response) {
    res.json(await storeSettings.get())
  },

  async updateStoreSettings(req: Request, res: Response) {
    const changes = z.object({
      announcementEnabled: z.boolean().optional(),
      announcementEn: z.string().trim().max(200).optional(),
      announcementKm: z.string().trim().max(200).optional(),
      orderingEnabled: z.boolean().optional(),
      orderingPausedMessage: z.string().trim().min(1).max(300).optional(),
      methodKhqr: z.boolean().optional(),
      methodCard: z.boolean().optional(),
      methodTelegram: z.boolean().optional(),
      methodWallet: z.boolean().optional(),
    }).parse(req.body)
    res.json(await storeSettings.update(changes, actor(res)))
  },

  // --- Promotions ------------------------------------------------------------
  async listPromotions(req: Request, res: Response) {
    const { q, isActive } = req.query
    const promotions = await adminService.listPromotions({
      q: q ? String(q) : undefined,
      isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
    })
    res.json({ promotions })
  },

  async promotion(req: Request, res: Response) {
    const params = z.object({ code: z.string().trim().min(1) }).parse(req.params)
    res.json(await adminService.promotion(params.code))
  },

  async createPromotion(req: Request, res: Response) {
    const body = z.object({
      code: z.string().trim().min(1).max(50),
      type: z.enum(['percentage', 'fixed']),
      value: z.coerce.number().min(0).max(100),
      minOrderAmount: z.coerce.number().optional().transform((v) => v ?? null),
      maxUses: z.coerce.number().optional().transform((v) => v ?? null),
      isActive: z.boolean().optional().default(true),
    }).parse(req.body)
    const promotion = await adminService.createPromotion(
      body.code,
      { type: body.type, value: body.value, minOrderAmount: body.minOrderAmount, maxUses: body.maxUses, isActive: body.isActive }
    )
    res.status(201).json({ promotion })
  },

  async updatePromotion(req: Request, res: Response) {
    const params = z.object({ code: z.string().trim().min(1) }).parse(req.params)
    const body = z.object({
      code: z.string().trim().optional(),
      type: z.enum(['percentage', 'fixed']).optional(),
      value: z.coerce.number().min(0).max(100).optional(),
      minOrderAmount: z.coerce.number().optional().transform((v) => v ?? null),
      maxUses: z.coerce.number().optional().transform((v) => v ?? null),
      isActive: z.boolean().optional(),
    }).parse(req.body)
    const promotion = await adminService.updatePromotion(params.code, {
      code: body.code,
      type: body.type,
      value: body.value,
      minOrderAmount: body.minOrderAmount,
      maxUses: body.maxUses,
      isActive: body.isActive,
    })
    res.json({ promotion })
  },

  async deletePromotion(req: Request, res: Response) {
    const params = z.object({ code: z.string().trim().min(1) }).parse(req.params)
    await adminService.deletePromotion(params.code)
    res.json({ ok: true })
  },

  // --- CSV exports -----------------------------------------------------------
  async exportOrders(req: Request, res: Response) {
    const filter = orderFilter.parse(req.query)
    const { items } = await orderService.search({ ...filter, page: 1, pageSize: EXPORT_LIMIT })
    sendCsv(res, `orders-${stamp()}.csv`, items, [
      { header: 'Order', value: (o) => o.id },
      { header: 'Placed at', value: (o) => o.createdAt },
      { header: 'Status', value: (o) => o.status },
      { header: 'Customer', value: (o) => o.name },
      { header: 'Email', value: (o) => o.email },
      { header: 'Items', value: (o) => o.itemCount },
      { header: 'Total (USD)', value: (o) => o.total.toFixed(2) },
      { header: 'Method', value: (o) => o.paymentMethod ?? 'khqr' },
      { header: 'Paid at', value: (o) => o.paidAt },
    ])
  },

  async exportPayments(req: Request, res: Response) {
    const filter = pageQuery.extend({
      status: emptyToUndefined(z.enum(['Pending', 'Paid', 'Failed', 'Expired'])),
      provider: emptyToUndefined(z.enum(['Bakong', 'Stripe', 'Telegram'])),
      q: searchText,
    }).parse(req.query)
    const { items } = await adminService.payments({ ...filter, page: 1, pageSize: EXPORT_LIMIT })
    sendCsv(res, `payments-${stamp()}.csv`, items, [
      { header: 'Attempt', value: (p) => p.id },
      { header: 'Order', value: (p) => p.orderId },
      { header: 'Created at', value: (p) => p.createdAt },
      { header: 'Provider', value: (p) => p.provider },
      { header: 'Amount', value: (p) => p.amount },
      { header: 'Currency', value: (p) => p.currency },
      { header: 'KHR rate', value: (p) => p.exchangeRate },
      { header: 'Status', value: (p) => p.status },
      { header: 'Transaction', value: (p) => p.providerTxnId ?? p.providerRef },
      { header: 'Payer account', value: (p) => p.fromAccountId },
      { header: 'Paid at', value: (p) => p.paidAt },
      { header: 'Failure', value: (p) => p.failureReason },
      { header: 'Customer email', value: (p) => p.customerEmail },
    ])
  },

  async exportCustomers(req: Request, res: Response) {
    const filter = pageQuery.extend({
      q: searchText,
      role: emptyToUndefined(z.enum(['admin', 'customer'])),
      status: emptyToUndefined(z.enum(['active', 'suspended'])),
    }).parse(req.query)
    const { items } = await adminService.users({ ...filter, page: 1, pageSize: EXPORT_LIMIT })
    sendCsv(res, `customers-${stamp()}.csv`, items, [
      { header: 'ID', value: (u) => u.id },
      { header: 'Name', value: (u) => u.name },
      { header: 'Email', value: (u) => u.email },
      { header: 'Role', value: (u) => (u.isAdmin ? 'admin' : 'customer') },
      { header: 'Status', value: (u) => u.status },
      { header: 'Telegram', value: (u) => u.telegramLinked },
      { header: 'Orders', value: (u) => u.orderCount },
      { header: 'Paid total (USD)', value: (u) => u.paidTotal.toFixed(2) },
      { header: 'Last order', value: (u) => u.lastOrderAt },
      { header: 'Joined', value: (u) => u.createdAt },
    ])
  },
}
