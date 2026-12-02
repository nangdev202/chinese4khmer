/**
 * Telegram Bot payments (https://core.telegram.org/bots/payments-stars).
 *
 * Flow: the API creates an invoice link with createInvoiceLink; the customer opens it in Telegram
 * and pays there. Telegram then sends the bot a `pre_checkout_query` (we must approve it within
 * 10 seconds) and, once charged, a message with `successful_payment`, which settles the order.
 *
 * Currency: Telegram Stars (XTR) by default; Telegram requires Stars for digital goods and
 * services. With TELEGRAM_PAYMENT_PROVIDER_TOKEN set, invoices are charged in USD instead.
 */
import { randomBytes } from 'node:crypto'
import { env } from '../../config/env.js'
import { HttpError } from '../../errors/httpError.js'
import { paymentRepository, type PaymentAttempt } from '../../repositories/paymentRepository.js'
import { webhookRepository } from '../../repositories/webhookRepository.js'
import { escapeHtml, telegramApi } from '../notifications/telegramBot.js'
import { recordOrderEventNow } from '../orderEvents.js'

/** Invoice links do not expire; unpaid attempts are closed after this long. */
const INVOICE_LIFETIME_MS = 24 * 60 * 60 * 1000

type TelegramUser = { id: number; username?: string; first_name?: string; last_name?: string }

type PreCheckoutQuery = {
  id: string
  from: TelegramUser
  currency: string
  total_amount: number
  invoice_payload: string
}

type SuccessfulPayment = {
  currency: string
  total_amount: number
  invoice_payload: string
  telegram_payment_charge_id: string
  provider_payment_charge_id?: string
}

export type TelegramUpdate = {
  update_id: number
  pre_checkout_query?: PreCheckoutQuery
  message?: {
    chat: { id: number; type: string }
    from?: TelegramUser
    text?: string
    successful_payment?: SuccessfulPayment
  }
}

function invoiceCurrency() {
  return env.TELEGRAM_PAYMENT_PROVIDER_TOKEN ? 'USD' : 'XTR'
}

/** Amount stored on the attempt: Stars for XTR, dollars for USD. */
function attemptAmount(usdTotal: number) {
  return invoiceCurrency() === 'XTR' ? Math.max(1, Math.ceil(usdTotal * env.TELEGRAM_STARS_PER_USD)) : usdTotal
}

/** Amount in Telegram's smallest units (Stars are whole; USD is in cents). */
function minorUnits(attempt: Pick<PaymentAttempt, 'amount' | 'currency'>) {
  return attempt.currency === 'XTR' ? Math.round(attempt.amount) : Math.round(attempt.amount * 100)
}

function displayName(user?: TelegramUser) {
  if (!user) return undefined
  return user.username ? `@${user.username}` : [user.first_name, user.last_name].filter(Boolean).join(' ') || String(user.id)
}

/** Checks that an invoice payment still applies to a pending attempt of an unpaid order. */
async function validatePayment(payload: string, currency: string, totalAmount: number) {
  const attempt = await paymentRepository.findAttemptByRef('Telegram', payload)
  if (!attempt) return { error: 'This invoice is no longer valid.' } as const
  if (attempt.status !== 'Pending') return { error: 'This invoice has already been used or expired.', attempt } as const
  if (attempt.currency !== currency || minorUnits(attempt) !== totalAmount) {
    return { error: 'The invoice amount does not match the order.', attempt } as const
  }
  return { attempt } as const
}

export const telegramPayments = {
  isConfigured() {
    return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_PAYMENTS_ENABLED)
  },

  publicConfig() {
    return {
      currency: invoiceCurrency(),
      starsPerUsd: invoiceCurrency() === 'XTR' ? env.TELEGRAM_STARS_PER_USD : undefined,
    }
  },

  /** Creates a Telegram invoice link for an order. */
  async createInvoice(order: { id: string; total: number; itemCount: number; orderType?: string }) {
    if (!this.isConfigured()) throw new HttpError(503, 'Telegram payments are not configured (set TELEGRAM_BOT_TOKEN)')
    const currency = invoiceCurrency()
    const amount = attemptAmount(order.total)
    const payload = `gem:${order.id}:${randomBytes(6).toString('hex')}`
    const expiresAt = new Date(Date.now() + INVOICE_LIFETIME_MS)
    const attemptId = await paymentRepository.createAttempt({
      orderId: order.id,
      method: 'telegram',
      provider: 'Telegram',
      amount,
      currency,
      providerRef: payload,
      expiresAt,
    })
    if (!attemptId) throw new HttpError(409, 'This order is no longer awaiting payment')

    let url: string
    try {
      url = await telegramApi<string>('createInvoiceLink', {
        title: order.orderType === 'wallet_topup' ? `GEMCambo wallet top-up #${order.id}` : `GEMCambo order #${order.id}`,
        description: order.orderType === 'wallet_topup'
          ? `USD wallet credit · $${order.total.toFixed(2)}`
          : `${order.itemCount} digital item${order.itemCount === 1 ? '' : 's'} · $${order.total.toFixed(2)}`,
        payload,
        currency,
        prices: [{ label: `Order #${order.id}`, amount: minorUnits({ amount, currency }) }],
        ...(currency === 'USD' ? { provider_token: env.TELEGRAM_PAYMENT_PROVIDER_TOKEN } : {}),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Telegram invoice could not be created'
      await paymentRepository.markAttemptFailed(attemptId, `Telegram: ${message}`, 'telegram')
      throw new HttpError(502, `Telegram payment is unavailable: ${message}`)
    }
    await recordOrderEventNow({
      orderId: order.id,
      type: 'payment.started',
      paymentMethod: 'telegram',
      amount,
      currency,
      source: 'customer',
      metadata: { attemptId },
    })
    return { url, amount, currency, expiresAt: expiresAt.toISOString() }
  },

  /** Handles one bot update (from polling or the webhook). */
  async handleUpdate(update: TelegramUpdate) {
    if (update.pre_checkout_query) {
      const query = update.pre_checkout_query
      const check = await validatePayment(query.invoice_payload, query.currency, query.total_amount)
      await telegramApi('answerPreCheckoutQuery', {
        pre_checkout_query_id: query.id,
        ok: !check.error,
        ...(check.error ? { error_message: check.error } : {}),
      })
      return
    }

    const message = update.message
    if (!message) return
    const payment = message.successful_payment
    if (payment) {
      // Telegram may redeliver updates; the charge ID makes settlement idempotent.
      if (!await webhookRepository.begin('Telegram', `charge:${payment.telegram_payment_charge_id}`, 'successful_payment')) return
      try {
        const check = await validatePayment(payment.invoice_payload, payment.currency, payment.total_amount)
        if (!check.attempt) throw new Error(check.error)
        const result = await paymentRepository.settleAttempt(check.attempt.id, {
          providerTxnId: payment.telegram_payment_charge_id,
          paidAt: new Date(),
          source: 'telegram',
          payer: displayName(message.from),
        })
        await webhookRepository.finish('Telegram', `charge:${payment.telegram_payment_charge_id}`)
        if (!result.updated) {
          await recordOrderEventNow({
            orderId: result.orderId,
            type: 'payment.mismatch',
            paymentMethod: 'telegram',
            amount: payment.total_amount,
            currency: payment.currency,
            source: 'telegram',
            message: 'Paid in Telegram for an order that was already paid. Refund the duplicate with refundStarPayment.',
            metadata: { transactionId: payment.telegram_payment_charge_id, payer: displayName(message.from) },
          })
        }
        await telegramApi('sendMessage', {
          chat_id: message.chat.id,
          parse_mode: 'HTML',
          text: result.updated
            ? `✅ Payment received for <b>order #${escapeHtml(result.orderId)}</b>. Thank you! Your order will be delivered shortly.`
            : `This order was already paid. If you were charged twice, reply here and we will refund you.`,
        }).catch(() => undefined)
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        await webhookRepository.finish('Telegram', `charge:${payment.telegram_payment_charge_id}`, reason)
        console.error(`Telegram payment ${payment.telegram_payment_charge_id} could not be applied: ${reason}`)
        const attempt = await paymentRepository.findAttemptByRef('Telegram', payment.invoice_payload)
        if (attempt) {
          await recordOrderEventNow({
            orderId: attempt.orderId,
            type: 'payment.mismatch',
            paymentMethod: 'telegram',
            amount: payment.total_amount,
            currency: payment.currency,
            source: 'telegram',
            message: `Charged in Telegram but not applied: ${reason}. Refund with refundStarPayment if needed.`,
            metadata: { transactionId: payment.telegram_payment_charge_id, payer: displayName(message.from) },
          })
        }
      }
      return
    }

    // Small helper commands, e.g. to find the chat ID for TELEGRAM_ADMIN_CHAT_ID.
    const text = message.text?.trim() ?? ''
    if (/^\/chatid(@\w+)?$/i.test(text)) {
      await telegramApi('sendMessage', {
        chat_id: message.chat.id,
        parse_mode: 'HTML',
        text: `This chat's ID is <code>${message.chat.id}</code>.\nSet TELEGRAM_ADMIN_CHAT_ID=${message.chat.id} in backend/.env to receive payment alerts here.`,
      })
    } else if (/^\/start(\s|$)/i.test(text) && message.chat.type === 'private') {
      await telegramApi('sendMessage', {
        chat_id: message.chat.id,
        text: 'Welcome to GEMCambo! Pay for your order from the store checkout with "Pay with Telegram", and you will get your confirmation here.',
      })
    }
  },
}
