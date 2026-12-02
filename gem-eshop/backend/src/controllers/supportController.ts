import type { Request, Response } from 'express'
import { z } from 'zod'
import { supportService } from '../services/supportService.js'
import { idSchema } from '../utils/validation.js'

const ticketSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(5000),
  orderId: idSchema.optional(),
})

const replySchema = z.object({ body: z.string().trim().min(1).max(5000) })

export const supportController = {
  /** Anyone can open a ticket; signed-in customers get it in their account. */
  async create(req: Request, res: Response) {
    const ticket = ticketSchema.parse(req.body)
    const ticketId = await supportService.create(ticket, res.locals.user?.userId)
    res.status(201).json({ ticketId })
  },

  async listMine(_req: Request, res: Response) {
    res.json({ tickets: await supportService.listMine(res.locals.user!.userId) })
  },

  async thread(req: Request, res: Response) {
    res.json(await supportService.threadForCustomer(idSchema.parse(req.params.ticketId), res.locals.user!.userId))
  },

  async reply(req: Request, res: Response) {
    const { body } = replySchema.parse(req.body)
    res.json(await supportService.customerReply(idSchema.parse(req.params.ticketId), res.locals.user!.userId, body))
  },

  async close(req: Request, res: Response) {
    res.json(await supportService.closeForCustomer(idSchema.parse(req.params.ticketId), res.locals.user!.userId))
  },
}
