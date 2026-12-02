import { Router } from 'express'
import { walletController } from '../controllers/walletController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authRequired } from '../middleware/authMiddleware.js'

export const walletRoutes = Router()

walletRoutes.use(authRequired)
walletRoutes.get('/', asyncHandler(walletController.account))
walletRoutes.post('/topups', asyncHandler(walletController.createTopup))
