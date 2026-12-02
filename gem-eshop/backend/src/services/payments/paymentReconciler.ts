import { env } from '../../config/env.js'
import { orderRepository } from '../../repositories/orderRepository.js'
import { paymentRepository } from '../../repositories/paymentRepository.js'
import { startBakongChecker } from './bakongChecker.js'
import { isBakongConfigured } from './khqrPayments.js'
import { paymentService, SETTLEMENT_GRACE_MS } from './paymentService.js'
import { stripePayments } from './stripePayments.js'
import { telegramPayments } from './telegramPayments.js'

const ORDERS_PER_TICK = 25

/**
 * Periodically re-checks unpaid card payments with Stripe, starts the Bakong KHQR checker, and closes
 * expired attempts, so an order is marked paid even when the customer closes the page right after
 * paying. Returns a function that stops the loop.
 */
export function startPaymentReconciler() {
  const intervalMs = env.BAKONG_RECONCILE_INTERVAL_SECONDS * 1000
  if (intervalMs === 0) {
    console.log('Payment reconciler disabled (BAKONG_RECONCILE_INTERVAL_SECONDS=0)')
    return () => {}
  }
  if (!isBakongConfigured() && !stripePayments.isConfigured() && !telegramPayments.isConfigured()) {
    console.warn('No payment method is configured; checkout and the payment reconciler are disabled')
    return () => {}
  }

  let running = false
  async function tick() {
    if (running) return
    running = true
    try {
      const cutoff = new Date(Date.now() - SETTLEMENT_GRACE_MS)
      await paymentRepository.expireStaleAttempts(cutoff)
      if (env.ORDER_UNPAID_CANCEL_HOURS > 0) {
        const closed = await orderRepository.cancelUnpaid(env.ORDER_UNPAID_CANCEL_HOURS)
        if (closed.length > 0) console.log(`Closed ${closed.length} unpaid order(s) after ${env.ORDER_UNPAID_CANCEL_HOURS}h: #${closed.join(', #')}`)
      }
      const orderIds = await paymentRepository.listOrdersWithOpenAttempts(cutoff, ORDERS_PER_TICK)
      for (const orderId of orderIds) {
        try {
          const result = await paymentService.syncOrder(orderId, 'reconciler')
          if (result.status === 'Paid') console.log(`Payment confirmed for order ${orderId}`)
        } catch (error) {
          console.error(`Payment reconcile failed for order ${orderId}:`, error instanceof Error ? error.message : error)
        }
      }
    } catch (error) {
      console.error('Payment reconciler tick failed:', error)
    } finally {
      running = false
    }
  }

  const timer = setInterval(() => void tick(), intervalMs)
  timer.unref()
  // KHQR checks have their own budget-aware loop; this one closes expired attempts and polls Stripe.
  const stopBakong = startBakongChecker()
  console.log(`Payment reconciler running every ${env.BAKONG_RECONCILE_INTERVAL_SECONDS}s`)
  return () => {
    clearInterval(timer)
    stopBakong()
  }
}
