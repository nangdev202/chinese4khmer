import type { Request, Response } from 'express'
import { z } from 'zod'
import { catalogService } from '../services/catalogService.js'

const querySchema = z.object({
  category: z.enum(['Top-up', 'Software', 'Games', 'Gift cards', 'eBook']).optional(),
  q: z.string().trim().max(100).optional(),
})

export const catalogController = {
  async list(req: Request, res: Response) {
    const query = querySchema.parse(req.query)
    res.json({ products: await catalogService.list(query) })
  },

  async get(req: Request, res: Response) {
    const productId = z.string().parse(req.params.productId)
    const product = await catalogService.get(productId)
    if (!product) {
      res.status(404).json({ error: 'Product not found' })
      return
    }
    res.json({ product })
  },
}
