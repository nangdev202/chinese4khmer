import { Router } from 'express'
import { supportController } from '../controllers/supportController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'

export const supportRoutes = Router()

supportRoutes.post('/tickets', asyncHandler(supportController.create))
