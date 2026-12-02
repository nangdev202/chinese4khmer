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
    throw new HttpError(502, result.responseMessage || 'Bakong could not confirm this payment')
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
