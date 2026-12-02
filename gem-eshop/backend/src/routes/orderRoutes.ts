import { Router } from 'express'
import { orderController } from '../controllers/orderController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authRequired } from '../middleware/authMiddleware.js'

export const orderRoutes = Router()

orderRoutes.use(authRequired)
orderRoutes.post('/', asyncHandler(orderController.create))
orderRoutes.get('/', asyncHandler(orderController.list))
orderRoutes.get('/:orderId', asyncHandler(orderController.detail))
