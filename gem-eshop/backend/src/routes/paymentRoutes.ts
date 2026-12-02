import express, { Router } from 'express'
import { paymentController } from '../controllers/paymentController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authRequired } from '../middleware/authMiddleware.js'
import { paymentRateLimit } from '../middleware/rateLimit.js'

/**
 * Provider webhooks. Mounted in app.ts BEFORE express.json(): Stripe signs the exact raw bytes.
 */
export const paymentWebhookRoutes = Router()

paymentWebhookRoutes.post('/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), asyncHandler(paymentController.stripeWebhook))
paymentWebhookRoutes.post('/telegram/webhook', express.json({ limit: '1mb' }), asyncHandler(paymentController.telegramWebhook))

export const paymentRoutes = Router()

paymentRoutes.get('/config', asyncHandler(paymentController.config))
paymentRoutes.get('/bakong/config', paymentController.bakongConfig)
paymentRoutes.use(authRequired, paymentRateLimit)
paymentRoutes.post('/status', asyncHandler(paymentController.checkStatus))
paymentRoutes.post('/bakong/qr', asyncHandler(paymentController.generateQr))
paymentRoutes.post('/bakong/status', asyncHandler(paymentController.checkStatus))
paymentRoutes.post('/stripe/checkout', asyncHandler(paymentController.stripeCheckout))
paymentRoutes.post('/telegram/invoice', asyncHandler(paymentController.telegramInvoice))
