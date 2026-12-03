import type { Request, Response } from 'express'
import { z } from 'zod'
import { adminService } from '../services/adminService.js'
import { authService } from '../services/authService.js'
import { orderService } from '../services/orderService.js'
import { storeSettings } from '../services/storeSettings.js'
import { statsRepository } from '../repositories/statsRepository.js'
import { daySpan, reportRepository } from '../repositories/reportRepository.js'
import { posService } from '../services/posService.js'
import { supportService } from '../services/supportService.js'
import { groceryRepository } from '../repositories/groceryRepository.js'
import { HttpError } from '../errors/httpError.js'
import { sendCsv } from '../utils/csv.js'
import { idSchema, pageQuery, searchText, isWholeCents, toCents } from '../utils/validation.js'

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

const promotionId = z.string().trim().min(1).max(100)
const optionalAmount = z.preprocess((value) => value === '' ? null : value, z.coerce.number().positive().max(1_000_000).nullable().optional())
const optionalCount = z.preprocess((value) => value === '' ? null : value, z.coerce.number().int().positive().max(1_000_000).nullable().optional())
const optionalDate = z.preprocess((value) => value === '' ? null : value, z.string().datetime({ offset: true }).nullable().optional())

const promotionBody = z.object({
  name: z.string().trim().min(2).max(100),
  kind: z.enum(['automatic', 'code']),
  code: z.preprocess((value) => typeof value === 'string' ? value.trim().toUpperCase() : value,
    z.string().regex(/^[A-Z0-9_-]{3,30}$/, 'Codes are 3-30 letters, numbers, - or _').nullable().optional()),
  type: z.enum(['percentage', 'fixed']),
  value: z.coerce.number().positive().max(1_000_000),
  scope: z.enum(['all', 'category', 'product']),
  targets: z.array(z.string().trim().min(1).max(100)).max(500).default([]),
  minOrderAmount: optionalAmount,
  maxUses: optionalCount,
  maxUsesPerCustomer: optionalCount,
  isActive: z.boolean().default(true),
  startsAt: optionalDate,
  endsAt: optionalDate,
}).superRefine((body, ctx) => {
  if (body.kind === 'code' && !body.code) ctx.addIssue({ code: 'custom', path: ['code'], message: 'Enter the code customers will type' })
  if (body.type === 'percentage' && body.value > 100) ctx.addIssue({ code: 'custom', path: ['value'], message: 'A percentage discount is at most 100' })
  // Compare with a tolerance: 1.15 * 100 is 114.99999999999999 in floating point.
  if (Math.abs(Math.round(body.value * 100) - body.value * 100) > 1e-6) {
    ctx.addIssue({ code: 'custom', path: ['value'], message: body.type === 'fixed' ? 'Use whole cents' : 'Use at most 2 decimals' })
  }
  if (body.startsAt && body.endsAt && new Date(body.endsAt) <= new Date(body.startsAt)) {
    ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'The end must be after the start' })
  }
})

const reportDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date')
const reportQuery = z.object({
  from: reportDay,
  to: reportDay,
  group: z.enum(['day', 'week', 'month']).optional(),
}).superRefine((query, ctx) => {
  if (query.to < query.from) ctx.addIssue({ code: 'custom', path: ['to'], message: 'The end date must be on or after the start date' })
  else if (daySpan(query.from, query.to) > 3660) ctx.addIssue({ code: 'custom', path: ['from'], message: 'Reports cover at most 10 years' })
  else if (query.group === 'day' && daySpan(query.from, query.to) > 400) {
    ctx.addIssue({ code: 'custom', path: ['group'], message: 'Group by week or month for ranges over 400 days' })
  }
})

const posItems = z.array(z.object({
  productId: z.string().trim().min(1).max(100),
  optionId: z.string().trim().min(1).max(100).optional(),
  playerId: z.string().trim().max(100).optional(),
})).min(1, 'Add at least one item').max(50)
const posCode = z.preprocess((value) => typeof value === 'string' && value.trim() ? value.trim().toUpperCase() : undefined, z.string().max(30).optional())
const posEmail = z.preprocess((value) => typeof value === 'string' && value.trim() ? value.trim() : undefined, z.string().email('Enter a valid email or leave it empty').max(254).optional())

export const adminController = {
  async listSuppliers(req: Request, res: Response) {
    const q = z.object({ q: z.string().trim().max(100).optional() }).parse(req.query)
    res.json({ items: await groceryRepository.suppliers(q.q || '') })
  },

  async createSupplier(req: Request, res: Response) {
    const body = z.object({
      name: z.string().trim().min(1).max(255),
      contactName: z.string().trim().max(100).optional(),
      phone: z.string().trim().max(50).optional(),
      email: z.string().email().max(254).or(z.literal('')).optional(),
      address: z.string().trim().max(500).optional(),
      status: z.enum(['active', 'inactive']).default('active'),
    }).parse(req.body)
    res.status(201).json({ supplier: await groceryRepository.createSupplier({
      ...body,
      email: body.email || undefined,
    }) })
  },

  async updateSupplier(req: Request, res: Response) {
    const supplierId = z.coerce.number().int().positive().parse(req.params.supplierId)
    const body = z.object({
      name: z.string().trim().min(1).max(255),
      contactName: z.string().trim().max(100).optional(),
      phone: z.string().trim().max(50).optional(),
      email: z.string().email().max(254).or(z.literal('')).optional(),
      address: z.string().trim().max(500).optional(),
      status: z.enum(['active', 'inactive']).default('active'),
    }).parse(req.body)
    res.json({ supplier: await groceryRepository.updateSupplier(supplierId, {
      ...body,
      email: body.email || undefined,
    }) })
  },

  async expenseCategories(_req: Request, res: Response) {
    res.json({ items: await groceryRepository.expenseCategories() })
  },

  async listExpenses(req: Request, res: Response) {
    const query = z.object({ from: day, to: day }).parse(req.query)
    res.json({ items: await groceryRepository.expenses(query.from, query.to) })
  },

  async createExpense(req: Request, res: Response) {
    const body = z.object({
      categoryId: z.coerce.number().int().positive(),
      amount: z.coerce.number().positive().max(1_000_000),
      currency: z.enum(['USD', 'KHR']).default('USD'),
      exchangeRate: z.coerce.number().positive().max(100_000).default(1),
      description: z.string().trim().min(1).max(1000),
      expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      paymentMethod: z.enum(['cash', 'bank', 'card', 'other']).default('cash'),
      reference: z.string().trim().max(255).optional(),
    }).parse(req.body)
    res.status(201).json({ expense: await groceryRepository.createExpense(body, actor(res)) })
  },

  /** POS: live prices for the register's ticket. */
  async posQuote(req: Request, res: Response) {
    const body = z.object({ items: posItems, promotionCode: posCode, email: posEmail }).parse(req.body)
    res.json({ quote: await posService.quote(body.items, body.promotionCode, body.email) })
  },

  /** POS: ring up a counter sale (cash is paid at once; KHQR waits for the scan). */
  async posSell(req: Request, res: Response) {
    const body = z.object({
      items: posItems,
      promotionCode: posCode,
      name: z.string().trim().max(100).optional(),
      email: posEmail,
      paymentMethod: z.enum(['cash', 'khqr']),
      cashReceived: z.coerce.number().nonnegative().max(1_000_000).optional(),
    }).parse(req.body)
    res.status(201).json(await posService.sell({ ...body, staffUserId: actor(res) }))
  },

  async posKhqr(req: Request, res: Response) {
    const { currency } = z.object({ currency: z.enum(['USD', 'KHR']).default('USD') }).parse(req.body ?? {})
    res.json(await posService.khqr(idSchema.parse(req.params.orderId), currency))
  },

  async posCheck(req: Request, res: Response) {
    const { now } = z.object({ now: z.boolean().optional() }).parse(req.body ?? {})
    res.json(await posService.check(idSchema.parse(req.params.orderId), now))
  },

  /** Sales report for a date range; groups by day up to 2 months, then week, then month unless told. */
  async report(req: Request, res: Response) {
    const query = reportQuery.parse(req.query)
    const span = daySpan(query.from, query.to)
    const group = query.group ?? (span <= 62 ? 'day' : span <= 190 ? 'week' : 'month')
    res.json({ report: await reportRepository.sales({ from: query.from, to: query.to, group }) })
  },

  async dashboard(req: Request, res: Response) {
    const { days } = z.object({ days: z.coerce.number().int().min(7).max(90).default(30) }).parse(req.query)
    res.json(await adminService.dashboard(days))
  },

  async balances(_req: Request, res: Response) {
    res.json(await adminService.balances())
  },

  async integrations(_req: Request, res: Response) {
    res.json(await adminService.integrations())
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
        .refine((value) => value !== 0 && isWholeCents(value), 'Use a non-zero amount in whole cents')
        .transform(toCents),
      description: z.string().trim().min(3).max(255),
      requestId: z.string().uuid(),
    }).parse(req.body)
    res.json(await adminService.adjustWallet(
      idSchema.parse(req.params.userId),
      actor(res),
      body.amount,
      body.description,
      body.requestId,
    ))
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
    const { q } = z.object({ q: searchText }).parse(req.query)
    res.json({ promotions: await adminService.listPromotions({ q }) })
  },

  async promotion(req: Request, res: Response) {
    res.json({ promotion: await adminService.promotion(promotionId.parse(req.params.promotionId)) })
  },

  async createPromotion(req: Request, res: Response) {
    res.status(201).json({ promotion: await adminService.createPromotion(promotionBody.parse(req.body)) })
  },

  async updatePromotion(req: Request, res: Response) {
    res.json({ promotion: await adminService.updatePromotion(promotionId.parse(req.params.promotionId), promotionBody.parse(req.body)) })
  },

  async setPromotionActive(req: Request, res: Response) {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body)
    res.json({ promotion: await adminService.setPromotionActive(promotionId.parse(req.params.promotionId), isActive) })
  },

  async deletePromotion(req: Request, res: Response) {
    await adminService.deletePromotion(promotionId.parse(req.params.promotionId))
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
