import { BakongKHQR, IndividualInfo, khqrData, MerchantInfo } from 'bakong-khqr'
import type { KHQROptionalData } from 'bakong-khqr'
import { env } from '../../config/env.js'
import { HttpError } from '../../errors/httpError.js'
import { paymentRepository } from '../../repositories/paymentRepository.js'
import { BakongQuotaError, bakongClient } from './bakongClient.js'
import { amountsMatch, convertFromUsd, enabledPaymentCurrencies, type PaymentCurrency } from './currency.js'
import type { PaymentAttempt } from '../../repositories/paymentRepository.js'
import type { AttemptCheck } from './types.js'

/**
 * A KHQR cannot be paid after its embedded expiry, but Bakong may take a moment to report a
 * transfer made just before it. Attempts are re-checked for this long after they expire.
 */
export const SETTLEMENT_GRACE_MS = 5 * 60 * 1000

export type BakongConfiguration = {
  accountType: 'individual' | 'merchant'
  accountId: string
  merchantName: string
  merchantCity: string
  merchantId?: string
  acquiringBank?: string
  mobileNumber?: string
  apiToken: string
}

export function getBakongConfiguration(): BakongConfiguration {
  const accountType = env.BAKONG_ACCOUNT_TYPE
  const required: Record<string, string | undefined> = {
    BAKONG_ACCOUNT_ID: env.BAKONG_ACCOUNT_ID,
    BAKONG_MERCHANT_NAME: env.BAKONG_MERCHANT_NAME,
    BAKONG_API_TOKEN: env.BAKONG_API_TOKEN,
    ...(accountType === 'merchant'
      ? { BAKONG_MERCHANT_ID: env.BAKONG_MERCHANT_ID, BAKONG_ACQUIRING_BANK: env.BAKONG_ACQUIRING_BANK }
      : {}),
  }
  const missing = Object.entries(required).filter(([, value]) => !value).map(([name]) => name)
  if (missing.length > 0) {
    throw new HttpError(
      503,
      `Bakong payment is not configured (${accountType} account). Set these server environment variables: ${missing.join(', ')}`,
    )
  }
  return {
    accountType,
    accountId: env.BAKONG_ACCOUNT_ID!,
    merchantName: env.BAKONG_MERCHANT_NAME!,
    merchantCity: env.BAKONG_MERCHANT_CITY,
    merchantId: env.BAKONG_MERCHANT_ID,
    acquiringBank: env.BAKONG_ACQUIRING_BANK,
    mobileNumber: env.BAKONG_MOBILE_NUMBER,
    apiToken: env.BAKONG_API_TOKEN!,
  }
}

export function isBakongConfigured() {
  try {
    getBakongConfiguration()
    return true
  } catch {
    return false
  }
}

/** Builds a dynamic KHQR string for a fixed amount in USD or KHR. Exported for the setup check script. */
export function buildKhqr(
  configuration: BakongConfiguration,
  payment: { amount: number; currency: PaymentCurrency; billNumber: string; expiresAt: Date },
) {
  const optionalData: KHQROptionalData = {
    currency: payment.currency === 'KHR' ? khqrData.currency.khr : khqrData.currency.usd,
    amount: payment.amount,
    billNumber: payment.billNumber,
    storeLabel: env.BAKONG_STORE_LABEL,
    terminalLabel: 'Web',
    ...(configuration.mobileNumber ? { mobileNumber: configuration.mobileNumber } : {}),
    expirationTimestamp: payment.expiresAt.getTime(),
  }
  const khqr = new BakongKHQR()
  const result = configuration.accountType === 'merchant'
    ? khqr.generateMerchant(new MerchantInfo(
        configuration.accountId,
        configuration.merchantName,
        configuration.merchantCity,
        configuration.merchantId!,
        configuration.acquiringBank!,
        optionalData,
      ))
    : khqr.generateIndividual(new IndividualInfo(
        configuration.accountId,
        configuration.merchantName,
        configuration.merchantCity,
        optionalData,
      ))
  if (result.status.code !== 0 || !result.data?.qr) {
    throw new HttpError(
      502,
      `Bakong KHQR generation failed: ${result.status.message ?? 'unknown error'}. Check the BAKONG_* settings (run npm run bakong:check).`,
    )
  }
  if (!BakongKHQR.verify(result.data.qr).isValid) {
    throw new HttpError(502, 'Generated KHQR failed validation. Check the BAKONG_* settings (run npm run bakong:check).')
  }
  return { qr: result.data.qr, md5: result.data.md5 }
}

export const khqrPayments = {
  isConfigured: isBakongConfigured,

  publicConfig() {
    const configured = isBakongConfigured()
    return {
      configured,
      /** Currency of catalog prices and order totals. */
      currency: env.BAKONG_CURRENCY,
      /** Currencies the customer can choose for the KHQR. */
      currencies: enabledPaymentCurrencies(),
      khrPerUsd: env.BAKONG_KHR_PER_USD,
      khrRounding: env.BAKONG_KHR_ROUNDING,
      merchantName: configured ? env.BAKONG_MERCHANT_NAME : undefined,
    }
  },

  /** Issues a KHQR for a USD order total, charged in the customer's chosen currency. */
  async generate(orderId: string, usdTotal: number, currency: PaymentCurrency) {
    if (!Number.isFinite(usdTotal) || usdTotal <= 0) {
      throw new HttpError(400, 'Payment amount must be greater than zero')
    }
    if (!enabledPaymentCurrencies().includes(currency)) {
      throw new HttpError(400, `Payment in ${currency} is not available`)
    }
    const configuration = getBakongConfiguration()
    const amount = convertFromUsd(usdTotal, currency)
    const exchangeRate = currency === 'KHR' ? env.BAKONG_KHR_PER_USD : undefined
    const expiresAt = new Date(Date.now() + env.BAKONG_QR_EXPIRY_SECONDS * 1000)
    const { qr, md5 } = buildKhqr(configuration, { amount, currency, billNumber: orderId, expiresAt })
    const deeplink = await bakongClient.generateDeeplink(qr, `/orders?created=${encodeURIComponent(orderId)}`)
    const saved = await paymentRepository.saveKhqrAttempt({
      orderId,
      amount,
      currency,
      exchangeRate,
      reference: orderId,
      qrPayload: qr,
      md5,
      deeplink,
      expiresAt,
    })
    if (!saved) throw new HttpError(409, 'This order is no longer awaiting payment')
    return {
      qr,
      reference: orderId,
      expiresAt: expiresAt.toISOString(),
      deeplink,
      merchantName: configuration.merchantName,
      currency,
      amount,
      ...(exchangeRate ? { exchangeRate } : {}),
    }
  },

  /**
   * Asks Bakong whether a KHQR attempt was paid and settles the order if so. A transfer that does
   * not match the QR (account, currency, amount) closes the attempt and raises a mismatch alert.
   */
  async checkAttempt(
    attempt: PaymentAttempt,
    source: 'customer' | 'reconciler',
    options: { minIntervalSeconds?: number } = {},
  ): Promise<AttemptCheck> {
    if (!attempt.md5) return { kind: 'pending' }
    // Throttle per attempt to stay within Bakong's daily request quota.
    const minInterval = (options.minIntervalSeconds ?? env.BAKONG_MIN_CHECK_INTERVAL_SECONDS) * 1000
    if (attempt.lastCheckedAt && Date.now() - attempt.lastCheckedAt.getTime() < minInterval) {
      return { kind: 'pending' }
    }
    const configuration = getBakongConfiguration()
    let lookup: Awaited<ReturnType<typeof bakongClient.checkTransactionByMd5>>
    try {
      lookup = await bakongClient.checkTransactionByMd5(attempt.md5, configuration.apiToken)
    } catch (error) {
      if (error instanceof BakongQuotaError) return { kind: 'paused' }
      throw error
    }
    if (lookup.kind === 'failed') {
      await paymentRepository.markAttemptFailed(attempt.id, lookup.message || 'Bakong reported the transfer as failed', 'bakong')
      return { kind: 'failed' }
    }
    if (lookup.kind === 'not_found') {
      await paymentRepository.touchAttempt(attempt.id)
      return { kind: 'pending' }
    }
    const { transaction } = lookup
    if (
      transaction.toAccountId.toLowerCase() !== configuration.accountId.toLowerCase() ||
      transaction.currency.toUpperCase() !== attempt.currency ||
      !amountsMatch(transaction.amount, attempt.amount)
    ) {
      console.error(`Bakong transaction ${transaction.hash} does not match order ${attempt.orderId}`)
      await paymentRepository.markAttemptFailed(
        attempt.id,
        `Received ${transaction.amount} ${transaction.currency} to ${transaction.toAccountId}; expected ${attempt.amount} ${attempt.currency}`,
        'bakong',
        'payment.mismatch',
        { transactionId: transaction.hash, payer: transaction.fromAccountId ?? undefined },
      )
      throw new HttpError(409, 'Bakong transaction details do not match this order. Please contact support.')
    }
    const paidAt = new Date(transaction.acknowledgedDateMs ?? transaction.createdDateMs ?? Date.now())
    await paymentRepository.settleAttempt(attempt.id, {
      providerTxnId: transaction.hash,
      paidAt,
      source: source === 'customer' ? 'bakong' : 'reconciler',
      fromAccountId: transaction.fromAccountId,
      toAccountId: transaction.toAccountId,
      payer: transaction.fromAccountId,
    })
    return { kind: 'paid', paidAt }
  },
}
