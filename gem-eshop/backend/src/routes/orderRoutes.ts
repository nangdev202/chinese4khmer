import { Router } from 'express'
import { orderController } from '../controllers/orderController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authOptional, authRequired } from '../middleware/authMiddleware.js'
import { paymentRateLimit } from '../middleware/rateLimit.js'

export const orderRoutes = Router()

orderRoutes.post('/quote', authOptional, asyncHandler(orderController.quote))
orderRoutes.use(authRequired)
orderRoutes.post('/', asyncHandler(orderController.create))
orderRoutes.get('/', asyncHandler(orderController.list))
orderRoutes.get('/:orderId', asyncHandler(orderController.detail))
orderRoutes.post('/:orderId/pay-with-wallet', paymentRateLimit, asyncHandler(orderController.payWithWallet))
orderRoutes.post('/:orderId/cancel', asyncHandler(orderController.cancel))
