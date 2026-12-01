import type { Request, Response } from 'express'
import { z } from 'zod'
import { HttpError } from '../errors/httpError.js'
import { orderService } from '../services/orderService.js'
import { paymentService } from '../services/paymentService.js'

export const paymentController = {
  async generateQr(req: Request, res: Response) {
    const body = z.object({ orderId: z.string() }).parse(req.body)
    const order = await orderService.requireOwnedOrder(
      body.orderId,
      res.locals.user!.userId,
    )
    const expiry = order.paymentExpiresAt ? Date.parse(order.paymentExpiresAt) : Number.NaN
    const payment = order.paymentQr && Number.isFinite(expiry) && expiry > Date.now()
      ? {
          qr: order.paymentQr,
          reference: order.paymentReference ?? body.orderId,
          expiresAt: order.paymentExpiresAt,
        }
      : await paymentService.generateQr(body.orderId, order.total)
    res.json(payment)
  },

  async checkStatus(req: Request, res: Response) {
    const body = z.object({ orderId: z.string() }).parse(req.body)
    const order = await orderService.findOwnedOrder(
      body.orderId,
      res.locals.user!.userId,
    )
    if (order.status !== 'Awaiting payment') {
      res.json({ status: order.status, expired: false })
      return
    }
    if (!order.paymentQr || !order.paymentExpiresAt) {
      throw new HttpError(409, 'Generate a current Bakong payment QR before checking payment')
    }
    const payment = await paymentService.checkStatus({
      orderId: order.id,
      amount: order.total,
      qr: order.paymentQr,
      expiresAt: order.paymentExpiresAt,
    })
    if (payment.status === 'Paid' || payment.status === 'Failed') {
      await orderService.markStatus(order.id, payment.status)
    }
    res.json(payment)
  },
}
