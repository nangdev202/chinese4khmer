import { Router } from 'express'
import { wishlistController } from '../controllers/wishlistController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authRequired } from '../middleware/authMiddleware.js'

export const wishlistRoutes = Router()

wishlistRoutes.use(authRequired)
wishlistRoutes.get('/', asyncHandler(wishlistController.list))
wishlistRoutes.put('/:productId', asyncHandler(wishlistController.add))
wishlistRoutes.delete('/:productId', asyncHandler(wishlistController.remove))
