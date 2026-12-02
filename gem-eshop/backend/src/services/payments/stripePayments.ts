/**
 * Card payments through Stripe Checkout (hosted payment page).
 *
 * Flow: the API creates a Checkout Session for the order and the browser is redirected to it.
 * Payment is confirmed either by the `checkout.session.completed` webhook (instant, needs
 * STRIPE_WEBHOOK_SECRET) or by polling the session (status checks + background reconciler),
 * so it also works on localhost without a webhook.
 */
import { randomUUID } from 'node:crypto'
import Stripe from 'stripe'
import { env } from '../../config/env.js'
import { HttpError } from '../../errors/httpError.js'
import { paymentRepository, type PaymentAttempt } from '../../repositories/paymentRepository.js'
import { refundRepository } from '../../repositories/refundRepository.js'
import { webhookRepository } from '../../repositories/webhookRepository.js'
import { recordOrderEventNow } from '../orderEvents.js'
import type { AttemptCheck } from './types.js'

/** Stripe's minimum Checkout Session lifetime is 30 minutes. */
const SESSION_LIFETIME_MS = 30 * 60 * 1000

let client: Stripe | undefined

function stripe() {
  if (!env.STRIPE_SECRET_KEY) throw new HttpError(503, 'Card payments are not configured (set STRIPE_SECRET_KEY)')
  client ??= new Stripe(env.STRIPE_SECRET_KEY)
  return client
}

function appUrl() {
  return env.APP_URL.replace(/\/+$/, '')
}

function toCents(amount: number) {
  return Math.round(amount * 100)
}

function fromMinorUnits(amount: number, currency: string) {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() })
    .resolvedOptions().maximumFractionDigits ?? 2
  return amount / 10 ** digits
}

export const stripePayments = {
  isConfigured() {
    return Boolean(env.STRIPE_SECRET_KEY)
  },

  async balance() {
    if (!env.STRIPE_SECRET_KEY) return { status: 'unconfigured' as const, currencies: [] }
    try {
      const balance = await stripe().balance.retrieve()
      const currencies = new Set([
        ...balance.available.map(({ currency }) => currency),
        ...balance.pending.map(({ currency }) => currency),
      ])
      return {
        status: 'available' as const,
        currencies: [...currencies].sort().map((currency) => {
          const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
          const divisor = 10 ** digits
          return {
            currency: currency.toUpperCase(),
            available: balance.available
              .filter((entry) => entry.currency === currency)
              .reduce((sum, entry) => sum + entry.amount, 0) / divisor,
            pending: balance.pending
              .filter((entry) => entry.currency === currency)
              .reduce((sum, entry) => sum + entry.amount, 0) / divisor,
          }
        }),
      }
    } catch {
      return { status: 'unavailable' as const, currencies: [], message: 'Stripe balance could not be retrieved.' }
    }
  },

  /** Starts a Stripe Checkout for an order and returns the hosted payment page URL. */
  async createCheckout(order: { id: string; total: number; email: string; itemCount: number; orderType?: string }) {
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS + 60_000)
    const attemptId = await paymentRepository.createAttempt({
      orderId: order.id,
      method: 'card',
      provider: 'Stripe',
      amount: order.total,
      currency: 'USD',
      providerRef: `pending:${randomUUID()}`,
      expiresAt,
    })
    if (!attemptId) throw new HttpError(409, 'This order is no longer awaiting payment')

    const orderUrl = `${appUrl()}/account/orders?created=${encodeURIComponent(order.id)}&payment=card`
    let session: Stripe.Checkout.Session
    try {
      session = await stripe().checkout.sessions.create(
        {
          mode: 'payment',
          line_items: [{
            quantity: 1,
            price_data: {
              currency: 'usd',
              unit_amount: toCents(order.total),
              product_data: {
                name: order.orderType === 'wallet_topup' ? `GEMCambo wallet top-up #${order.id}` : `GEMCambo order #${order.id}`,
                description: order.orderType === 'wallet_topup'
                  ? `USD wallet credit · $${order.total.toFixed(2)}`
                  : `${order.itemCount} digital item${order.itemCount === 1 ? '' : 's'}`,
              },
            },
          }],
          customer_email: order.email,
          client_reference_id: order.id,
          metadata: { orderId: order.id, attemptId: String(attemptId) },
          payment_intent_data: { metadata: { orderId: order.id, attemptId: String(attemptId) } },
          success_url: `${orderUrl}&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${orderUrl}&cancelled=1`,
          expires_at: Math.floor((Date.now() + SESSION_LIFETIME_MS) / 1000),
        },
        { idempotencyKey: `gem-order-${order.id}-attempt-${attemptId}` },
      )
    } catch (error) {
      await paymentRepository.markAttemptFailed(
        attemptId,
        error instanceof Error ? `Stripe: ${error.message}` : 'Stripe checkout could not be created',
        'stripe',
      )
      throw new HttpError(502, error instanceof Error ? `Card payment is unavailable: ${error.message}` : 'Card payment is unavailable')
    }
    if (!session.url) throw new HttpError(502, 'Stripe did not return a payment page')
    await paymentRepository.setProviderRef(attemptId, session.id)
    await recordOrderEventNow({
      orderId: order.id,
      type: 'payment.started',
      paymentMethod: 'card',
      amount: order.total,
      currency: 'USD',
      source: 'customer',
      metadata: { attemptId, sessionId: session.id },
    })
    return { url: session.url, expiresAt: expiresAt.toISOString() }
  },

  /** Polls Stripe for an attempt's session (used by status checks and the reconciler). */
  async checkAttempt(attempt: PaymentAttempt, source: 'customer' | 'reconciler'): Promise<AttemptCheck> {
    if (!attempt.providerRef || attempt.providerRef.startsWith('pending:')) return { kind: 'pending' }
    const session = await stripe().checkout.sessions.retrieve(attempt.providerRef)
    return applySession(session, attempt, source === 'customer' ? 'stripe' : 'reconciler')
  },

  /** Verifies and applies a Stripe webhook. Throws HttpError(400) for a bad signature. */
  async handleWebhook(rawBody: Buffer, signature: string | undefined) {
    if (!env.STRIPE_WEBHOOK_SECRET) throw new HttpError(503, 'STRIPE_WEBHOOK_SECRET is not set')
    let event: Stripe.Event
    try {
      event = stripe().webhooks.constructEvent(rawBody, signature ?? '', env.STRIPE_WEBHOOK_SECRET)
    } catch {
      throw new HttpError(400, 'Invalid Stripe signature')
    }
    if (!await webhookRepository.begin('Stripe', event.id, event.type)) return
    try {
      await applyEvent(event)
      await webhookRepository.finish('Stripe', event.id)
    } catch (error) {
      await webhookRepository.finish('Stripe', event.id, error instanceof Error ? error.message : String(error))
      throw error
    }
  },
}

async function attemptForSession(session: Stripe.Checkout.Session) {
  return paymentRepository.findAttemptByRef('Stripe', session.id)
}

/** Settles, fails, or expires an attempt according to its Checkout Session. */
async function applySession(
  session: Stripe.Checkout.Session,
  attempt: PaymentAttempt,
  source: 'stripe' | 'reconciler',
): Promise<AttemptCheck> {
  if (session.payment_status === 'paid') {
    if (session.currency?.toUpperCase() !== 'USD' || session.amount_total !== toCents(attempt.amount)) {
      await paymentRepository.markAttemptFailed(
        attempt.id,
        `Stripe charged ${(session.amount_total ?? 0) / 100} ${session.currency?.toUpperCase()}; expected ${attempt.amount} USD`,
        source,
        'payment.mismatch',
      )
      return { kind: 'failed' }
    }
    const paymentIntentId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
    const paidAt = new Date()
    await paymentRepository.settleAttempt(attempt.id, {
      providerTxnId: paymentIntentId ?? session.id,
      paidAt,
      source,
      payer: session.customer_details?.email ?? null,
    })
    return { kind: 'paid', paidAt }
  }
  if (session.status === 'expired') {
    await paymentRepository.markAttemptExpired(attempt.id)
    return { kind: 'expired' }
  }
  await paymentRepository.touchAttempt(attempt.id)
  return { kind: 'pending' }
}

async function applyEvent(event: Stripe.Event) {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
    case 'checkout.session.expired': {
      const attempt = await attemptForSession(event.data.object)
      if (attempt) await applySession(event.data.object, attempt, 'stripe')
      return
    }
    case 'checkout.session.async_payment_failed': {
      const attempt = await attemptForSession(event.data.object)
      if (attempt) await paymentRepository.markAttemptFailed(attempt.id, 'Card payment failed', 'stripe')
      return
    }
    case 'charge.refunded': {
      const charge = event.data.object
      const paymentIntentId = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id
      const attempt = paymentIntentId ? await paymentRepository.findAttemptByTxn('Stripe', paymentIntentId) : undefined
      const orderId = attempt?.orderId ?? charge.metadata?.orderId
      if (!orderId) return
      for (const refund of charge.refunds?.data ?? []) {
        if (refund.status !== 'succeeded') continue
        await refundRepository.record({
          orderId,
          provider: 'Stripe',
          providerRefundId: refund.id,
          amount: fromMinorUnits(refund.amount, refund.currency),
          currency: refund.currency,
          paymentIntentId,
          source: 'stripe',
        })
      }
      return
    }
    case 'refund.created':
    case 'refund.updated': {
      const refund = event.data.object
      if (refund.status !== 'succeeded') return
      const paymentIntentId = typeof refund.payment_intent === 'string'
        ? refund.payment_intent
        : refund.payment_intent?.id
      const attempt = paymentIntentId ? await paymentRepository.findAttemptByTxn('Stripe', paymentIntentId) : undefined
      const orderId = attempt?.orderId ?? refund.metadata?.orderId
      if (!orderId) return
      await refundRepository.record({
        orderId,
        provider: 'Stripe',
        providerRefundId: refund.id,
        amount: fromMinorUnits(refund.amount, refund.currency),
        currency: refund.currency,
        paymentIntentId,
        source: 'stripe',
      })
      return
    }
    default:
      return
  }
}
