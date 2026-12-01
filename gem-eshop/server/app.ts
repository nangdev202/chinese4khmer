import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { env } from './config/env.js'
import { authRoutes } from './routes/authRoutes.js'
import { orderRoutes } from './routes/orderRoutes.js'
import { paymentRoutes } from './routes/paymentRoutes.js'
import { catalogRoutes } from './routes/catalogRoutes.js'
import { wishlistRoutes } from './routes/wishlistRoutes.js'
import { adminRoutes } from './routes/adminRoutes.js'
import { supportRoutes } from './routes/supportRoutes.js'
import { errorHandler } from './middleware/errorHandler.js'
import { checkDatabaseConnection } from './db.js'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(cors({
    origin: [...new Set([
      env.APP_URL,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ])],
    credentials: true,
  }))
  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())

  app.get('/api/health', async (_req, res) => {
    try {
      await checkDatabaseConnection()
      res.json({ status: 'ok', database: 'connected' })
    } catch {
      res.status(503).json({ status: 'error', database: 'disconnected' })
    }
  })
  app.use('/api/auth', authRoutes)
  app.use('/api/products', catalogRoutes)
  app.use('/api/wishlist', wishlistRoutes)
  app.use('/api/orders', orderRoutes)
  app.use('/api/admin', adminRoutes)
  app.use('/api/payments', paymentRoutes)
  app.use('/api/support', supportRoutes)
  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' })
  })
  app.use(errorHandler)
  return app
}
