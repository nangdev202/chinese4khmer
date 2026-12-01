import { createHash } from 'node:crypto'
import { BakongKHQR, khqrData, MerchantInfo } from 'bakong-khqr'
import { z } from 'zod'
import { env } from '../config/env.js'
import { HttpError } from '../errors/httpError.js'
import { paymentRepository } from '../repositories/paymentRepository.js'

const bakongStatusResponseSchema = z.object({
  responseCode: z.number().int(),
  responseMessage: z.string().nullish().transform((message) => message ?? ''),
  data: z.object({
    toAccountId: z.string(),
    currency: z.string(),
    amount: z.coerce.number().finite(),
  }).nullable().optional(),
})

function getBakongConfiguration() {
  const {
    BAKONG_ACCOUNT_ID,
    BAKONG_MERCHANT_NAME,
    BAKONG_MERCHANT_CITY,
    BAKONG_MERCHANT_ID,
    BAKONG_ACQUIRING_BANK,
    BAKONG_API_TOKEN,
  } = env
  if (
    !BAKONG_ACCOUNT_ID ||
    !BAKONG_MERCHANT_NAME ||
    !BAKONG_MERCHANT_CITY ||
    !BAKONG_MERCHANT_ID ||
    !BAKONG_ACQUIRING_BANK ||
    !BAKONG_API_TOKEN
  ) {
    const missingSettings = [
      !BAKONG_ACCOUNT_ID && 'BAKONG_ACCOUNT_ID',
      !BAKONG_MERCHANT_NAME && 'BAKONG_MERCHANT_NAME',
      !BAKONG_MERCHANT_CITY && 'BAKONG_MERCHANT_CITY',
      !BAKONG_MERCHANT_ID && 'BAKONG_MERCHANT_ID',
      !BAKONG_ACQUIRING_BANK && 'BAKONG_ACQUIRING_BANK',
      !BAKONG_API_TOKEN && 'BAKONG_API_TOKEN',
    ].filter((name): name is string => Boolean(name))
    throw new HttpError(
      503,
      `Bakong payment is not configured. Set these server environment variables: ${missingSettings.join(', ')}`,
    )
  }
  return {
    accountId: BAKONG_ACCOUNT_ID,
    merchantName: BAKONG_MERCHANT_NAME,
    merchantCity: BAKONG_MERCHANT_CITY,
    merchantId: BAKONG_MERCHANT_ID,
    acquiringBank: BAKONG_ACQUIRING_BANK,
    apiToken: BAKONG_API_TOKEN,
  }
}

function getBakongEndpoint(path: string) {
  const baseUrl = env.BAKONG_API_URL
    .replace(/\/+$/, '')
    .replace(/\/v1$/i, '')
  return `${baseUrl}/v1/${path}`
}

function computeMd5(qrPayload: string): string {
  return createHash('md5').update(qrPayload).digest('hex')
}

export const paymentService = {
  async generateQr(orderId: string, amount: number) {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new HttpError(400, 'Payment amount must be greater than zero')
    }
    const configuration = getBakongConfiguration()
    const expiresAt = new Date(Date.now() + env.BAKONG_QR_EXPIRY_SECONDS * 1000)
    const merchantInfo = new MerchantInfo(
      configuration.accountId,
      configuration.merchantName,
      configuration.merchantCity,
      configuration.merchantId,
      configuration.acquiringBank,
      {
        currency: khqrData.currency.usd,
        amount,
        billNumber: orderId,
        storeLabel: 'GEMCambo',
        terminalLabel: 'Web',
        expirationTimestamp: expiresAt.getTime(),
      },
    )
    const result = new BakongKHQR().generateMerchant(merchantInfo)
    if (result.status.code !== 0 || !result.data?.qr) {
      throw new HttpError(502, `Bakong KHQR generation failed: ${result.status.message}. Please verify your BAKONG_ACCOUNT_ID, BAKONG_MERCHANT_ID, BAKONG_ACQUIRING_BANK and BAKONG_API_TOKEN in .env`)
    }
    const reference = orderId
    const saved = await paymentRepository.saveAttempt({
      orderId,
      amount,
      currency: env.BAKONG_CURRENCY,
      reference,
      qrPayload: result.data.qr,
      expiresAt,
    })
    if (!saved) throw new HttpError(409, 'This order is no longer awaiting payment')
    return { qr: result.data.qr, reference, expiresAt: expiresAt.toISOString() }
  },

  async checkStatus(payment: {
    orderId: string
    amount: number
    qr: string
    expiresAt?: string
  }) {
    const configuration = getBakongConfiguration()
    const md5 = computeMd5(payment.qr)
    const response = await fetch(
      getBakongEndpoint('check_transaction_by_md5'),
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${configuration.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ md5 }),
        signal: AbortSignal.timeout(10_000),
      },
    )
    if (!response.ok) {
      throw new HttpError(502, `Bakong status check failed with HTTP ${response.status}`)
    }
    const body: unknown = await response.json().catch(() => null)
    const parsed = bakongStatusResponseSchema.safeParse(body)
    if (!parsed.success) {
      throw new HttpError(502, 'Bakong returned an invalid payment status response')
    }
    const result = parsed.data
    if (result.responseCode === 0) {
      const transaction = result.data
      if (!transaction) throw new HttpError(502, 'Bakong response omitted transaction details')
      if (
        transaction.toAccountId.toLowerCase() !== configuration.accountId.toLowerCase() ||
        transaction.currency !== env.BAKONG_CURRENCY ||
        Math.round(transaction.amount * 100) !== Math.round(payment.amount * 100)
      ) {
        throw new HttpError(409, 'Bakong transaction details do not match this order')
      }
      return { status: 'Paid' as const, expired: false }
    }
    if (result.responseCode === 1 && /not found|could not be found/i.test(result.responseMessage)) {
      const expiresAt = payment.expiresAt ? Date.parse(payment.expiresAt) : Number.NaN
      return {
        status: 'Awaiting payment' as const,
        expired: Number.isFinite(expiresAt) && Date.now() >= expiresAt,
      }
    }
    if (result.responseCode === 1 && /failed/i.test(result.responseMessage)) {
      return { status: 'Failed' as const, expired: false }
    }
    throw new HttpError(502, result.responseMessage || 'Bakong could not confirm this payment')
  },
}
