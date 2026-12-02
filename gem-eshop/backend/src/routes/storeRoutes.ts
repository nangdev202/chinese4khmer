import { Router } from 'express'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { storeSettings } from '../services/storeSettings.js'

/** /api/store: public store state (announcement banner, whether ordering is open). */
export const storeRoutes = Router()

storeRoutes.get('/settings', asyncHandler(async (_req, res) => {
  res.json(await storeSettings.publicView())
}))
