import { Router } from 'express'
import { adminController } from '../controllers/adminController.js'
import { adminRequired } from '../middleware/adminRequired.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authRequired } from '../middleware/authMiddleware.js'

export const adminRoutes = Router()

adminRoutes.use(authRequired, adminRequired)
adminRoutes.get('/orders', asyncHandler(adminController.listOrders))
adminRoutes.patch('/orders/:orderId/status', asyncHandler(adminController.updateOrderStatus))
