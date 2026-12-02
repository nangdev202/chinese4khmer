import { Router } from 'express'
import { supportController } from '../controllers/supportController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authOptional, authRequired } from '../middleware/authMiddleware.js'
import { supportRateLimit } from '../middleware/rateLimit.js'

export const supportRoutes = Router()

supportRoutes.post('/tickets', supportRateLimit, authOptional, asyncHandler(supportController.create))
supportRoutes.get('/tickets', authRequired, asyncHandler(supportController.listMine))
supportRoutes.get('/tickets/:ticketId', authRequired, asyncHandler(supportController.thread))
supportRoutes.post('/tickets/:ticketId/replies', authRequired, supportRateLimit, asyncHandler(supportController.reply))
supportRoutes.post('/tickets/:ticketId/close', authRequired, asyncHandler(supportController.close))
