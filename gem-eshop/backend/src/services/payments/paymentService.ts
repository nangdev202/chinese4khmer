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
import { bakongChecker } from './bakongChecker.js'
import type { CheckTrigger } from './bakongChecker.js'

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
   * Reports an order's payment status, asking Stripe about open card attempts and, when `check`
   * says a person asked, Bakong about open KHQRs (see bakongChecker), and settles it if paid. Telegram attempts are settled by bot updates, so
   * for them this only reports the current status. Safe to call concurrently.
   */
  async syncOrder(
    orderId: string,
    source: 'customer' | 'reconciler' = 'customer',
    /** check: a person asked, so ask Bakong now. watch: a payment page or POS screen is open. */
    options: { check?: CheckTrigger; watch?: boolean } = {},
  ): Promise<PaymentSyncResult> {
    const order = await orderRepository.findById(orderId)
    if (!order) throw new HttpError(404, 'Order not found')
    if (order.status !== 'Awaiting payment') {
      return { status: order.status as OrderStatus, expired: false, paidAt: order.paidAt }
    }

    const attempts = await paymentRepository.listOpenAttempts(orderId, new Date(Date.now() - SETTLEMENT_GRACE_MS))
    let attemptFailed = false
    let checksPaused = false

    for (const attempt of attempts.filter((item) => item.provider === 'Stripe')) {
      const result = await stripePayments.checkAttempt(attempt, source)
      if (result.kind === 'paid') return { status: 'Paid', expired: false, paidAt: result.paidAt.toISOString() }
    }

    // KHQR: Bakong is asked by bakongChecker within the daily budget. Page polls only mark the
    // order as watched; a person asking (or returning from the banking app) gets a check now.
    const khqr = attempts.filter((item) => item.provider === 'Bakong')
    if (khqr.length > 0) {
      if (source === 'customer' || options.watch) bakongChecker.watch(orderId)
      if (options.check) {
        const results = await bakongChecker.checkNow(orderId, options.check, source)
        if (results.some((result) => result.kind === 'paid')) {
          const paid = await orderRepository.findById(orderId)
          return { status: 'Paid', expired: false, paidAt: paid?.paidAt }
        }
        if (results[0]?.kind === 'failed' && khqr[0].method === 'khqr') attemptFailed = true
        // A round that ran while this one waited may have settled the order.
        const latest = await orderRepository.findById(orderId)
        if (latest && latest.status !== 'Awaiting payment') {
          return { status: latest.status as OrderStatus, expired: false, paidAt: latest.paidAt }
        }
      }
      checksPaused = await bakongChecker.paused()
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
