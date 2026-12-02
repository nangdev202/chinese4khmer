/**
 * Thin client for the Bakong Open API (https://api-bakong.nbc.gov.kh/document).
 *
 * Notes from the Bakong docs that shape this client:
 * - Every endpoint answers HTTP 200 with { responseCode, responseMessage, errorCode, data };
 *   responseCode 0 means success. Invalid or expired tokens answer HTTP 401.
 * - The API only accepts requests from Cambodian IP addresses. Requests from abroad usually
 *   time out or are refused, which is reported here as a network error with that hint.
 * - Access tokens expire (90 days at the time of writing) and are renewed at the Bakong portal.
 */
import { z } from 'zod'
import { env } from '../../config/env.js'
import { HttpError } from '../../errors/httpError.js'

const REQUEST_TIMEOUT_MS = 10_000

const envelopeSchema = z.object({
  responseCode: z.number().int(),
  responseMessage: z.string().nullish().transform((message) => message ?? ''),
  errorCode: z.number().int().nullish(),
  data: z.unknown().optional(),
})

const transactionSchema = z.object({
  hash: z.string(),
  fromAccountId: z.string().nullish(),
  toAccountId: z.string(),
  currency: z.string(),
  amount: z.coerce.number().finite(),
  description: z.string().nullish(),
  createdDateMs: z.number().nullish(),
  acknowledgedDateMs: z.number().nullish(),
})

export type BakongTransaction = z.infer<typeof transactionSchema>

export type TransactionLookup =
  | { kind: 'paid'; transaction: BakongTransaction }
  | { kind: 'not_found' }
  | { kind: 'failed'; message: string }

/** Bakong error codes for check_transaction_by_md5 (responseCode 1). */
const ERROR_NOT_FOUND = 1
const ERROR_TRANSACTION_FAILED = 3

/**
 * Bakong caps transaction checks per token per day. Once the cap is hit, checks are paused until
 * midnight in Cambodia (UTC+7) instead of failing every request.
 */
let checksPausedUntil = 0

function nextCambodiaMidnight(now = Date.now()) {
  const offsetMs = 7 * 60 * 60 * 1000
  const local = new Date(now + offsetMs)
  local.setUTCHours(24, 0, 0, 0)
  return local.getTime() - offsetMs
}

export function bakongChecksPaused() {
  return Date.now() < checksPausedUntil
}

export function bakongChecksResumeAt() {
  return bakongChecksPaused() ? new Date(checksPausedUntil) : undefined
}

export class BakongQuotaError extends HttpError {
  constructor() {
    super(503, 'Bakong daily check limit reached; automatic KHQR confirmation resumes at midnight (Cambodia time).')
  }
}

/** Bakong answered the batched lookup in a way this client does not understand. */
export class BakongBulkUnsupportedError extends Error {}

/** Most md5s Bakong accepts in one check_transaction_by_md5_list request. */
export const BAKONG_BULK_LIMIT = 50

const bulkItemSchema = z.object({
  md5: z.string(),
  status: z.string().nullish(),
  message: z.string().nullish(),
  data: z.unknown().nullish(),
})

/** Quota and token errors look the same on every endpoint. */
function throwForCommonErrors(result: { errorCode?: number | null; responseMessage: string }) {
  if (/request limit|limit .*exceeded|too many/i.test(result.responseMessage)) {
    if (!bakongChecksPaused()) {
      checksPausedUntil = nextCambodiaMidnight()
      console.warn(`Bakong: ${result.responseMessage} Checks paused until ${new Date(checksPausedUntil).toISOString()}.`)
    }
    throw new BakongQuotaError()
  }
  if (result.errorCode === 6 || /unauthori[sz]ed|token/i.test(result.responseMessage)) {
    throw new HttpError(502, 'Bakong rejected the API token. Renew BAKONG_API_TOKEN at https://api-bakong.nbc.gov.kh and restart the server.')
  }
}

export function bakongEndpoint(path: string) {
  const baseUrl = env.BAKONG_API_URL.replace(/\/+$/, '').replace(/\/v1$/i, '')
  return `${baseUrl}/v1/${path}`
}

async function post(path: string, body: unknown, options: { token?: string; timeoutMs?: number } = {}) {
  let response: Response
  try {
    response = await fetch(bakongEndpoint(path), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS),
    })
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError'
    throw new HttpError(
      502,
      timedOut
        ? 'Bakong did not respond in time. The Bakong API only accepts requests from Cambodian IP addresses.'
        : 'Could not reach the Bakong API. Check the server network connection and BAKONG_API_URL.',
    )
  }
  if (response.status === 401 || response.status === 403) {
    throw new HttpError(502, 'Bakong rejected the API token. Renew BAKONG_API_TOKEN at https://api-bakong.nbc.gov.kh and restart the server.')
  }
  if (!response.ok) {
    throw new HttpError(502, `Bakong request failed with HTTP ${response.status}`)
  }
  const parsed = envelopeSchema.safeParse(await response.json().catch(() => null))
  if (!parsed.success) throw new HttpError(502, 'Bakong returned an unexpected response')
  return parsed.data
}

export const bakongClient = {
  /** Looks up the transfer (if any) made against a generated KHQR, identified by the QR's md5. */
  async checkTransactionByMd5(md5: string, token: string): Promise<TransactionLookup> {
    if (bakongChecksPaused()) throw new BakongQuotaError()
    const result = await post('check_transaction_by_md5', { md5 }, { token })
    if (result.responseCode === 0) {
      const transaction = transactionSchema.safeParse(result.data)
      if (!transaction.success) throw new HttpError(502, 'Bakong response omitted transaction details')
      return { kind: 'paid', transaction: transaction.data }
    }
    if (result.errorCode === ERROR_NOT_FOUND || /not found|could not be found/i.test(result.responseMessage)) {
      return { kind: 'not_found' }
    }
    if (result.errorCode === ERROR_TRANSACTION_FAILED || /failed/i.test(result.responseMessage)) {
      return { kind: 'failed', message: result.responseMessage }
    }
    throwForCommonErrors(result)
    throw new HttpError(502, result.responseMessage || 'Bakong could not confirm this payment')
  },

  /**
   * Looks up up to 50 KHQRs in ONE request (counts once against the daily cap). Only transfers
   * Bakong reports with full details count as paid; everything else stays pending. Throws
   * BakongBulkUnsupportedError when the answer is not understood, so callers fall back to
   * single lookups.
   */
  async checkTransactionsByMd5List(md5s: string[], token: string): Promise<Map<string, TransactionLookup>> {
    if (bakongChecksPaused()) throw new BakongQuotaError()
    if (md5s.length === 0 || md5s.length > BAKONG_BULK_LIMIT) throw new Error(`Pass 1-${BAKONG_BULK_LIMIT} md5s`)
    let result: Awaited<ReturnType<typeof post>>
    try {
      result = await post('check_transaction_by_md5_list', md5s, { token })
    } catch (error) {
      if (error instanceof HttpError && /HTTP 4\d\d|unexpected response/.test(error.message)) {
        throw new BakongBulkUnsupportedError(error.message)
      }
      throw error
    }
    const lookups = new Map<string, TransactionLookup>(md5s.map((md5) => [md5.toLowerCase(), { kind: 'not_found' }]))
    if (result.responseCode !== 0) {
      throwForCommonErrors(result)
      // Nothing found at all is reported as an error by some Bakong versions.
      if (result.errorCode === ERROR_NOT_FOUND || /not found|could not be found/i.test(result.responseMessage)) return lookups
      throw new BakongBulkUnsupportedError(result.responseMessage || `responseCode ${result.responseCode}`)
    }
    const items = z.array(bulkItemSchema).safeParse(result.data ?? [])
    if (!items.success) throw new BakongBulkUnsupportedError('Unexpected check_transaction_by_md5_list response')
    for (const item of items.data) {
      const key = item.md5.toLowerCase()
      if (!lookups.has(key)) continue
      const transaction = transactionSchema.safeParse(item.data)
      if (transaction.success && (!item.status || /success/i.test(item.status))) {
        lookups.set(key, { kind: 'paid', transaction: transaction.data })
      }
    }
    return lookups
  },

  /**
   * Creates a short link that opens the payer's Bakong app with the QR pre-filled.
   * `callbackPath` is where the app sends the payer back afterwards. Bakong rejects non-public
   * source URLs (e.g. localhost), so source info is only sent when APP_URL is public https.
   * Best effort: returns undefined when Bakong cannot create one.
   */
  async generateDeeplink(qr: string, callbackPath = '/') {
    const appUrl = env.APP_URL.replace(/\/+$/, '')
    const isPublic = /^https:\/\//i.test(appUrl) && !/localhost|127\.0\.0\.1/i.test(appUrl)
    const sourceInfo = isPublic
      ? {
          appIconUrl: `${appUrl}/gemcambo-icon.svg`,
          appName: env.BAKONG_STORE_LABEL,
          appDeepLinkCallback: `${appUrl}${callbackPath}`,
        }
      : undefined
    try {
      const result = await post(
        'generate_deeplink_by_qr',
        { qr, ...(sourceInfo ? { sourceInfo } : {}) },
        { timeoutMs: 5_000 },
      )
      const data = z.object({ shortLink: z.string().url() }).safeParse(result.data)
      return result.responseCode === 0 && data.success ? data.data.shortLink : undefined
    } catch {
      return undefined
    }
  },

  /** Returns whether a Bakong account ID (e.g. name@bank) exists. */
  async checkAccount(accountId: string) {
    const result = await post('check_bakong_account', { accountId })
    return result.responseCode === 0
  },
}
