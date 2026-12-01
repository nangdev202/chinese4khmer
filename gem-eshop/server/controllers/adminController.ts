import type { Request, Response } from 'express'
import { z } from 'zod'
import { orderService } from '../services/orderService.js'

export const adminController = {
  async listOrders(_req: Request, res: Response) {
    const orders = await orderService.listAll()
    res.json({ orders })
  },

  async updateOrderStatus(req: Request, res: Response) {
    const body = z.object({ status: z.enum(['Awaiting payment', 'Paid', 'Failed']) }).parse(req.body)
    const orderId = z.string().parse(req.params.orderId)
    const order = await orderService.setAdminStatus(orderId, body.status)
    res.json({ order })
  },
}
