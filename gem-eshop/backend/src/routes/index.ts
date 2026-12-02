import { Router } from 'express'
import { checkDatabaseConnection } from '../database/pool.js'
import { adminRoutes } from './adminRoutes.js'
import { authRoutes } from './authRoutes.js'
import { catalogRoutes } from './catalogRoutes.js'
import { orderRoutes } from './orderRoutes.js'
import { paymentRoutes } from './paymentRoutes.js'
import { storeRoutes } from './storeRoutes.js'
import { supportRoutes } from './supportRoutes.js'
import { wishlistRoutes } from './wishlistRoutes.js'
import { walletRoutes } from './walletRoutes.js'

/** Every API route, mounted under /api by createApp(). */
export const apiRoutes = Router()

apiRoutes.get('/health', async (_req, res) => {
  try {
    await checkDatabaseConnection()
    res.json({ status: 'ok', database: 'connected' })
  } catch {
    res.status(503).json({ status: 'error', database: 'disconnected' })
  }
})
apiRoutes.use('/auth', authRoutes)
apiRoutes.use('/products', catalogRoutes)
apiRoutes.use('/wishlist', wishlistRoutes)
apiRoutes.use('/wallet', walletRoutes)
apiRoutes.use('/orders', orderRoutes)
apiRoutes.use('/admin', adminRoutes)
apiRoutes.use('/payments', paymentRoutes)
apiRoutes.use('/support', supportRoutes)
apiRoutes.use('/store', storeRoutes)
