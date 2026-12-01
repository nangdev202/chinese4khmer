import { Router } from 'express'
import { paymentController } from '../controllers/paymentController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authRequired } from '../middleware/authMiddleware.js'

export const paymentRoutes = Router()

paymentRoutes.post('/bakong/webhook', asyncHandler(paymentController.webhook))
paymentRoutes.post('/bakong/qr', authRequired, asyncHandler(paymentController.generateQr))
