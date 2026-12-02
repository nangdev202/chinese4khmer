import { notificationRepository } from '../../repositories/notificationRepository.js'
import { TelegramApiError, isTelegramBotConfigured, telegramApi } from './telegramBot.js'

const INTERVAL_MS = 5_000
const BATCH_SIZE = 20

let running = false
let timer: NodeJS.Timeout | undefined

async function deliver(notification: { channel: string; recipient: string; body: string }) {
  if (notification.channel !== 'telegram') throw new Error(`Unknown channel ${notification.channel}`)
  await telegramApi('sendMessage', {
    chat_id: notification.recipient,
    text: notification.body,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
  })
}

/** Sends every due notification once. Safe to call often; overlapping calls are skipped. */
export async function dispatchNotifications() {
  if (running || !isTelegramBotConfigured()) return
  running = true
  try {
    const due = await notificationRepository.listDue(BATCH_SIZE)
    for (const notification of due) {
      try {
        await deliver(notification)
        await notificationRepository.markSent(notification.id)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        await notificationRepository.markFailed(notification.id, notification.attempts, message)
        console.error(`Notification ${notification.id} failed: ${message}`)
        // Respect Telegram's flood control before trying the rest of the batch.
        if (error instanceof TelegramApiError && error.retryAfter) break
      }
    }
  } catch (error) {
    console.error('Notification dispatch failed:', error instanceof Error ? error.message : error)
  } finally {
    running = false
  }
}

/** Nudges the dispatcher right after an event so alerts arrive within a second. */
export function kickNotifications() {
  if (timer) setImmediate(() => void dispatchNotifications())
}

/** Starts the background sender. Returns a stop function. */
export function startNotificationDispatcher() {
  if (!isTelegramBotConfigured()) {
    console.log('Telegram alerts disabled (TELEGRAM_BOT_TOKEN not set)')
    return () => {}
  }
  timer = setInterval(() => void dispatchNotifications(), INTERVAL_MS)
  timer.unref()
  void dispatchNotifications()
  return () => {
    clearInterval(timer)
    timer = undefined
  }
}
