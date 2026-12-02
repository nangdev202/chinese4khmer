import type { Request, Response } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { HttpError } from '../errors/httpError.js'
import { orderService } from '../services/orderService.js'
import { khqrPayments } from '../services/payments/khqrPayments.js'
import { paymentService } from '../services/payments/paymentService.js'
import { stripePayments } from '../services/payments/stripePayments.js'
import { handleTelegramUpdate } from '../services/payments/telegramUpdates.js'
import { telegramPayments, type TelegramUpdate } from '../services/payments/telegramPayments.js'

const orderId = z.string().regex(/^[1-9]\d{0,15}$/, 'Invalid order ID')
const orderIdBody = z.object({ orderId })
// manual: the customer tapped "Check payment status"; check: 'return' when they came back from
// their banking app. Plain polls only read the order.
const statusBody = z.object({ orderId, manual: z.boolean().optional(), check: z.enum(['manual', 'return']).optional() })
const generateQrBody = z.object({ orderId, currency: z.enum(['USD', 'KHR']).default('USD') })

export const paymentController = {
  /** Every payment method and its public settings. */
  async config(_req: Request, res: Response) {
    res.json(await paymentService.publicConfig())
  },

  /** KHQR-only settings (kept for older clients). */
  bakongConfig(_req: Request, res: Response) {
    res.json(khqrPayments.publicConfig())
  },

  async generateQr(req: Request, res: Response) {
    const { orderId, currency } = generateQrBody.parse(req.body)
    const order = await orderService.requireOwnedOrder(orderId, res.locals.user!.userId)
    const expiry = order.paymentExpiresAt ? Date.parse(order.paymentExpiresAt) : Number.NaN
    const sameQr = order.paymentMethod === 'khqr' && (order.paymentCurrency ?? 'USD') === currency
    // Reuse the current QR (same currency) while it has at least 30 seconds left, so refreshes
    // don't pile up attempts. Switching currency issues a new QR; the old one stays payable.
    if (order.paymentQr && sameQr && Number.isFinite(expiry) && expiry - Date.now() > 30_000) {
      res.json({
        qr: order.paymentQr,
        reference: order.paymentReference ?? orderId,
        expiresAt: order.paymentExpiresAt,
        deeplink: order.paymentDeeplink,
        merchantName: env.BAKONG_MERCHANT_NAME,
        currency,
        amount: order.paymentAmount ?? order.total,
        ...(currency === 'KHR' ? { exchangeRate: env.BAKONG_KHR_PER_USD } : {}),
      })
      return
    }
    res.json(await khqrPayments.generate(orderId, order.total, currency))
  },

  async stripeCheckout(req: Request, res: Response) {
    const { orderId } = orderIdBody.parse(req.body)
    const order = await orderService.requireOwnedOrder(orderId, res.locals.user!.userId)
    res.json(await stripePayments.createCheckout(order))
  },

  async telegramInvoice(req: Request, res: Response) {
    const { orderId } = orderIdBody.parse(req.body)
    const order = await orderService.requireOwnedOrder(orderId, res.locals.user!.userId)
    res.json(await telegramPayments.createInvoice(order))
  },

  /** Status of any payment method; asks Bakong/Stripe about open attempts. */
  async checkStatus(req: Request, res: Response) {
    const { orderId, manual, check } = statusBody.parse(req.body)
    await orderService.findOwnedOrder(orderId, res.locals.user!.userId)
    res.json(await paymentService.syncOrder(orderId, 'customer', { check: check ?? (manual ? 'manual' : undefined) }))
  },

  /** Stripe webhook. Mounted with a raw body parser (signature verification needs the exact bytes). */
  async stripeWebhook(req: Request, res: Response) {
    if (!Buffer.isBuffer(req.body)) throw new HttpError(400, 'Expected a raw request body')
    await stripePayments.handleWebhook(req.body, req.header('stripe-signature'))
    res.json({ received: true })
  },

  /** Telegram bot webhook (TELEGRAM_BOT_UPDATES=webhook). Authenticated by the secret token header. */
  async telegramWebhook(req: Request, res: Response) {
    if (!env.TELEGRAM_WEBHOOK_SECRET || req.header('x-telegram-bot-api-secret-token') !== env.TELEGRAM_WEBHOOK_SECRET) {
      throw new HttpError(401, 'Invalid Telegram webhook secret')
    }
    res.json({ ok: true })
    await handleTelegramUpdate(req.body as TelegramUpdate)
  },
}
