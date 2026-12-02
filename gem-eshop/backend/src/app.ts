import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { env } from './config/env.js'
import { errorHandler } from './middleware/errorHandler.js'
import { apiRoutes } from './routes/index.js'
import { paymentWebhookRoutes } from './routes/paymentRoutes.js'

/** Builds the Express app (no listening), so scripts and tests can reuse it. */
export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY === true ? 1 : env.TRUST_PROXY)
  app.use(helmet())
  app.use(cors({
    origin: [...new Set([
      env.APP_URL,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ])],
    credentials: true,
  }))
  // Webhooks first: they need the raw body, which express.json() would consume.
  app.use('/api/payments', paymentWebhookRoutes)
  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())

  app.use('/api', apiRoutes)
  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' })
  })
  app.use(errorHandler)
  return app
}
