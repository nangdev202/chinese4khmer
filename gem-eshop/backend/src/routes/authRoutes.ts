import { Router } from 'express'
import { authController } from '../controllers/authController.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authOptional, authRequired } from '../middleware/authMiddleware.js'
import { authRateLimit } from '../middleware/rateLimit.js'

export const authRoutes = Router()

authRoutes.post('/signup', authRateLimit, asyncHandler(authController.signup))
authRoutes.post('/login', authRateLimit, asyncHandler(authController.login))
authRoutes.post('/logout', authController.logout)
authRoutes.get('/telegram/config', authController.telegramConfig)
authRoutes.get('/telegram/start', authController.telegramStart)
authRoutes.get('/telegram/callback', asyncHandler(authController.telegramCallback))
authRoutes.post('/telegram/complete', authRateLimit, asyncHandler(authController.telegramComplete))
// 200 with { user: null } for visitors, so the storefront can check the session without a 401.
authRoutes.get('/session', authOptional, asyncHandler(authController.session))
authRoutes.get('/me', authRequired, asyncHandler(authController.me))
authRoutes.patch('/me', authRequired, asyncHandler(authController.updateProfile))
authRoutes.get('/me/security', authRequired, asyncHandler(authController.security))
authRoutes.put('/me/password', authRequired, authRateLimit, asyncHandler(authController.changePassword))
