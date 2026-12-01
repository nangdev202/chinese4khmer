import type { Request, Response } from 'express'
import { z } from 'zod'
import { supportService } from '../services/supportService.js'

const ticketSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(5000),
})

export const supportController = {
  async create(req: Request, res: Response) {
    const ticket = ticketSchema.parse(req.body)
    const ticketId = await supportService.create(ticket)
    res.status(201).json({ ticketId })
  },
}
