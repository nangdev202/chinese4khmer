/**
 * Receives Telegram bot updates (payments, /chatid) by long polling, so Telegram payments work
 * on localhost. In production you can switch to a webhook with TELEGRAM_BOT_UPDATES=webhook.
 */
import { env } from '../../config/env.js'
import { TelegramApiError, telegramApi } from '../notifications/telegramBot.js'
import { telegramPayments, type TelegramUpdate } from './telegramPayments.js'

const ALLOWED_UPDATES = ['message', 'pre_checkout_query']

export async function handleTelegramUpdate(update: TelegramUpdate) {
  try {
    await telegramPayments.handleUpdate(update)
  } catch (error) {
    console.error(`Telegram update ${update.update_id} failed:`, error instanceof Error ? error.message : error)
  }
}

/** Starts long polling. Returns a stop function. */
export function startTelegramUpdates() {
  if (!env.TELEGRAM_BOT_TOKEN || env.TELEGRAM_BOT_UPDATES !== 'polling') return () => {}
  const controller = new AbortController()
  let offset = 0
  let warnedConflict = false

  async function loop() {
    while (!controller.signal.aborted) {
      try {
        const updates = await telegramApi<TelegramUpdate[]>(
          'getUpdates',
          { offset, timeout: 25, allowed_updates: ALLOWED_UPDATES },
          { timeoutMs: 35_000, signal: controller.signal },
        )
        for (const update of updates) {
          offset = update.update_id + 1
          await handleTelegramUpdate(update)
        }
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof TelegramApiError && error.errorCode === 409 && !warnedConflict) {
          warnedConflict = true
          console.warn('Telegram polling conflict: a webhook is set or another server is polling this bot. Use TELEGRAM_BOT_UPDATES=webhook or stop the other instance.')
        } else if (!(error instanceof TelegramApiError && error.errorCode === 409)) {
          console.error('Telegram polling failed:', error instanceof Error ? error.message : error)
        }
        await new Promise((resolve) => setTimeout(resolve, 5_000))
      }
    }
  }

  void loop()
  console.log('Telegram bot listening for updates (long polling)')
  return () => controller.abort()
}
