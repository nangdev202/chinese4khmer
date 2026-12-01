import type { Request, Response } from 'express'
import { z } from 'zod'
import { wishlistService } from '../services/wishlistService.js'

export const wishlistController = {
  async list(_req: Request, res: Response) {
    const products = await wishlistService.list(res.locals.user!.userId)
    res.json({ products })
  },

  async add(req: Request, res: Response) {
    const productId = z.string().parse(req.params.productId)
    const products = await wishlistService.add(res.locals.user!.userId, productId)
    res.status(200).json({ products })
  },

  async remove(req: Request, res: Response) {
    const productId = z.string().parse(req.params.productId)
    await wishlistService.remove(res.locals.user!.userId, productId)
    res.status(204).end()
  },
}
