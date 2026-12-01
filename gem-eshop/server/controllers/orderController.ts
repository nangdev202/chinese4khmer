import type { Request, Response } from 'express'
import { z } from 'zod'
import { orderService } from '../services/orderService.js'

const itemSchema = z.object({
  productId: z.string().trim().min(1).max(100),
  optionId: z.string().trim().min(1).max(100).optional(),
  playerId: z.string().trim().max(100).optional(),
})

export const orderController = {
  async create(req: Request, res: Response) {
    const body = z.object({
      name: z.string().trim().min(1).max(100),
      email: z.string().email(),
      items: z.array(itemSchema).min(1).max(100),
    }).parse(req.body)
    const order = await orderService.create(
      res.locals.user!.userId,
      body.name,
      body.email,
      body.items,
    )
    res.status(201).json({ order })
  },

  async list(_req: Request, res: Response) {
    const orders = await orderService.list(res.locals.user!.userId)
    res.json({ orders })
  },
}
