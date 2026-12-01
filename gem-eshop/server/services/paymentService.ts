import crypto from 'node:crypto'
import { env } from '../config/env.js'
import { HttpError } from '../errors/httpError.js'
import { orderRepository } from '../repositories/orderRepository.js'
import { paymentRepository } from '../repositories/paymentRepository.js'

export const paymentService = {
  verifyWebhookSignature(signature: unknown, body: unknown) {
    if (!env.BAKONG_WEBHOOK_SECRET) {
      throw new HttpError(503, 'Bakong webhook secret is not configured')
    }
    const digest = crypto
      .createHmac('sha256', env.BAKONG_WEBHOOK_SECRET)
      .update(JSON.stringify(body))
      .digest('hex')
    const supplied = typeof signature === 'string' ? Buffer.from(signature) : null
    const expected = Buffer.from(digest)
    if (!supplied || supplied.length !== expected.length ||
      !crypto.timingSafeEqual(supplied, expected)) {
      throw new HttpError(401, 'Invalid webhook signature')
    }
  },

  async generateQr(orderId: string, amount: number) {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new HttpError(400, 'Payment amount must be greater than zero')
    }
    if (!env.BAKONG_API_URL || !env.BAKONG_MERCHANT_ID || !env.BAKONG_API_TOKEN) {
      throw new HttpError(503, 'Bakong payment credentials are not configured')
    }
    const response = await fetch(`${env.BAKONG_API_URL}/v1/qr/generate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.BAKONG_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        merchantId: env.BAKONG_MERCHANT_ID,
        billNumber: orderId,
        amount,
        currency: env.BAKONG_CURRENCY,
      }),
    })
    if (!response.ok) {
      throw new Error(`Bakong QR request failed with status ${response.status}`)
    }
    const payment = await response.json() as { qr?: string; reference?: string }
    if (!payment.qr) throw new Error('Bakong QR response did not include a QR payload')
    const reference = payment.reference ?? orderId
    await orderRepository.updatePayment(orderId, payment.reference ?? null, payment.qr)
    await paymentRepository.createAttempt({
      orderId,
      amount,
      currency: env.BAKONG_CURRENCY,
      reference,
      qrPayload: payment.qr,
    })
    return { qr: payment.qr, reference }
  },
}
