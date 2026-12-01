import type { Request, Response } from 'express'
import { z } from 'zod'
import { orderService } from '../services/orderService.js'
import { paymentService } from '../services/paymentService.js'

export const paymentController = {
  async webhook(req: Request, res: Response) {
    paymentService.verifyWebhookSignature(req.headers['x-bakong-signature'], req.body)
    const body = z.object({
      orderId: z.string(),
      status: z.enum(['Paid', 'Failed']),
    }).parse(req.body)
    await orderService.markStatus(body.orderId, body.status)
    res.status(204).end()
  },

  async generateQr(req: Request, res: Response) {
    const body = z.object({ orderId: z.string() }).parse(req.body)
    const order = await orderService.requireOwnedOrder(
      body.orderId,
      res.locals.user!.userId,
    )
    const payment = order.paymentQr
      ? { qr: order.paymentQr, reference: order.paymentReference ?? body.orderId }
      : await paymentService.generateQr(body.orderId, order.total)
    res.json(payment)
  },
}
