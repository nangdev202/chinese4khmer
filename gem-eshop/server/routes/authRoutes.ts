import { Router } from 'express'
import { authController } from '../controllers/authController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authRequired } from '../middleware/authMiddleware.js'

export const authRoutes = Router()

authRoutes.post('/signup', asyncHandler(authController.signup))
authRoutes.post('/login', asyncHandler(authController.login))
authRoutes.post('/logout', authController.logout)
authRoutes.get('/telegram/config', authController.telegramConfig)
authRoutes.get('/telegram/start', authController.telegramStart)
authRoutes.get('/telegram/callback', asyncHandler(authController.telegramCallback))
authRoutes.post('/telegram/complete', asyncHandler(authController.telegramComplete))
authRoutes.get('/me', authRequired, asyncHandler(authController.me))
authRoutes.patch('/me', authRequired, asyncHandler(authController.updateProfile))
