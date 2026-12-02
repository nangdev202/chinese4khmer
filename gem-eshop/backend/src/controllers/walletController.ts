import type { Request, Response } from 'express'
import { z } from 'zod'
import { walletService } from '../services/walletService.js'

export const walletController = {
  async account(_req: Request, res: Response) {
    res.json(await walletService.account(res.locals.user!.userId))
  },

  async createTopup(req: Request, res: Response) {
    const body = z.object({
      amount: z.number().min(1).max(500).refine((value) => Math.round(value * 100) === value * 100, 'Use whole cents'),
      paymentMethod: z.enum(['khqr', 'card', 'telegram']).default('khqr'),
    }).parse(req.body)
    const order = await walletService.createTopup(res.locals.user!.userId, body.amount, body.paymentMethod)
    res.status(201).json({ order })
  },
}
