/**
 * Payment orchestration across methods: KHQR (Bakong), card (Stripe), Telegram.
 * Provider-specific logic lives in khqrPayments, stripePayments and telegramPayments.
 */
import { HttpError } from '../../errors/httpError.js'
import { orderRepository } from '../../repositories/orderRepository.js'
import { paymentRepository } from '../../repositories/paymentRepository.js'
import type { OrderStatus } from '../../types/payments.js'
import { storeSettings } from '../storeSettings.js'
import { isTelegramBotConfigured } from '../notifications/telegramBot.js'
import { khqrPayments, SETTLEMENT_GRACE_MS } from './khqrPayments.js'
import { stripePayments } from './stripePayments.js'
import { telegramPayments } from './telegramPayments.js'
import type { PaymentSyncResult } from './types.js'

export { SETTLEMENT_GRACE_MS }

export const paymentService = {
  /** Payment methods offered at checkout and their public settings. */
  /** A method is offered when its provider is configured and the admin has not switched it off. */
  async publicConfig() {
    const settings = await storeSettings.get()
    return {
      methods: {
        khqr: { ...khqrPayments.publicConfig(), enabled: khqrPayments.isConfigured() && settings.methodKhqr },
        card: { enabled: stripePayments.isConfigured() && settings.methodCard, currency: 'USD' },
        telegram: { ...telegramPayments.publicConfig(), enabled: telegramPayments.isConfigured() && settings.methodTelegram },
        wallet: { enabled: settings.methodWallet },
      },
      alerts: { telegram: isTelegramBotConfigured() },
    }
  },

  /**
   * Asks the providers about every open attempt of an order (KHQR via Bakong, cards via Stripe)
   * and settles the order when one was paid. Telegram attempts are settled by bot updates, so
   * for them this only reports the current status. Safe to call concurrently.
   */
  async syncOrder(
    orderId: string,
    source: 'customer' | 'reconciler' = 'customer',
    options: { manual?: boolean } = {},
  ): Promise<PaymentSyncResult> {
    const order = await orderRepository.findById(orderId)
    if (!order) throw new HttpError(404, 'Order not found')
    if (order.status !== 'Awaiting payment') {
      return { status: order.status as OrderStatus, expired: false, paidAt: order.paidAt }
    }

    const attempts = await paymentRepository.listOpenAttempts(orderId, new Date(Date.now() - SETTLEMENT_GRACE_MS))
    let attemptFailed = false
    let checksPaused = false
    for (const [index, attempt] of attempts.entries()) {
      const result = attempt.provider === 'Bakong'
        // A customer pressing "Check status" may ask more often than automatic polling.
        ? await khqrPayments.checkAttempt(attempt, source, options.manual ? { minIntervalSeconds: 5 } : {})
        : await stripePayments.checkAttempt(attempt, source)
      if (result.kind === 'paused') checksPaused = true
      if (result.kind === 'paid') {
        return { status: 'Paid', expired: false, paidAt: result.paidAt.toISOString() }
      }
      if (result.kind === 'failed' && index === 0 && attempt.method === 'khqr') attemptFailed = true
    }

    const expiry = order.paymentExpiresAt ? Date.parse(order.paymentExpiresAt) : Number.NaN
    return {
      status: 'Awaiting payment',
      expired: attemptFailed || !Number.isFinite(expiry) || Date.now() >= expiry,
      ...(attemptFailed ? { attemptFailed } : {}),
      ...(checksPaused ? { checksPaused } : {}),
    }
  },
}
