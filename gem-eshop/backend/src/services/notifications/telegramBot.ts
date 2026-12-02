/**
 * Minimal Telegram Bot API client (https://core.telegram.org/bots/api).
 * Used for admin payment alerts and Telegram Bot payments.
 */
import { env } from '../../config/env.js'

export class TelegramApiError extends Error {
  constructor(message: string, readonly errorCode?: number, readonly retryAfter?: number) {
    super(message)
    this.name = 'TelegramApiError'
  }
}

export function isTelegramBotConfigured() {
  return Boolean(env.TELEGRAM_BOT_TOKEN)
}

type ApiResponse<T> = {
  ok: boolean
  result?: T
  description?: string
  error_code?: number
  parameters?: { retry_after?: number }
}

/** Calls a Bot API method. Throws TelegramApiError with Telegram's description on failure. */
export async function telegramApi<T = unknown>(
  method: string,
  params: Record<string, unknown> = {},
  options: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<T> {
  const token = env.TELEGRAM_BOT_TOKEN
  if (!token) throw new TelegramApiError('TELEGRAM_BOT_TOKEN is not set')
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 15_000)
  let response: Response
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new TelegramApiError(`Could not reach Telegram (${error instanceof Error ? error.name : 'network error'})`)
  }
  const body = await response.json().catch(() => null) as ApiResponse<T> | null
  if (!body?.ok) {
    throw new TelegramApiError(
      body?.description ?? `Telegram request failed with HTTP ${response.status}`,
      body?.error_code ?? response.status,
      body?.parameters?.retry_after,
    )
  }
  return body.result as T
}

/** Escapes text for Telegram's HTML parse mode. */
export function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
