import { Router } from 'express'
import { catalogController } from '../controllers/catalogController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'

export const catalogRoutes = Router()

catalogRoutes.get('/', asyncHandler(catalogController.list))
catalogRoutes.get('/:productId', asyncHandler(catalogController.get))
