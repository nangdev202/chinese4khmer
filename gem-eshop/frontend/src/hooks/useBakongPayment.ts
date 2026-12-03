import { useCallback, useEffect, useRef, useState } from 'react'
import type { PaymentCurrency, StoreOrder } from '../types/store'
import { paymentsApi } from '../api'
import type { BakongPublicConfig } from '../api'
import { estimateRiel } from '../utils/formatPrice'
import { loadPaymentsConfig } from './usePaymentsConfig'

const POLL_INTERVAL_MS = 4_000
/** Away from the page at least this long counts as "went to the banking app to pay". */
const RETURN_MIN_AWAY_MS = 8_000
const CURRENCY_STORAGE_KEY = 'gemcambo-pay-currency'

/** Store-wide KHQR settings (merchant name, currencies, riel rate). */
async function loadBakongConfig(): Promise<BakongPublicConfig | null> {
  return (await loadPaymentsConfig())?.methods.khqr ?? null
}

/** The currency this customer last paid in (USD by default). */
export function preferredPaymentCurrency(): PaymentCurrency {
  try {
    return window.localStorage.getItem(CURRENCY_STORAGE_KEY) === 'KHR' ? 'KHR' : 'USD'
  } catch {
    return 'USD'
  }
}

function savePreferredCurrency(currency: PaymentCurrency) {
  try {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency)
  } catch {
    // Storage unavailable: the choice still applies to this order.
  }
}

type PaymentState = {
  status: StoreOrder['status']
  qr?: string
  reference?: string
  expiresAt?: string
  deeplink?: string
  paidAt?: string
  /** Currency and amount encoded in the current QR. */
  qrCurrency?: PaymentCurrency
  qrAmount?: number
  expired: boolean
  attemptFailed: boolean
  checksPaused: boolean
  working?: 'qr' | 'status'
  error?: string
}

function stateFromOrder(order: StoreOrder): PaymentState {
  return {
    status: order.status,
    qr: order.paymentQr,
    reference: order.paymentReference,
    expiresAt: order.paymentExpiresAt,
    deeplink: order.paymentDeeplink,
    paidAt: order.paidAt,
    qrCurrency: order.paymentQr ? order.paymentCurrency ?? 'USD' : undefined,
    qrAmount: order.paymentQr ? order.paymentAmount ?? order.total : undefined,
    expired: false,
    attemptFailed: false,
    checksPaused: false,
    error: order.paymentError,
  }
}

/**
 * KHQR payment state for one order: lets the customer pick USD or KHR, generates the QR,
 * counts down to its expiry, and (when `autoPoll` is on) checks Bakong every few seconds
 * while the QR is payable and the tab is visible. The server also reconciles payments in
 * the background, so closing the page never loses one.
 */
export function useBakongPayment(
  order: StoreOrder,
  options: {
    autoPoll?: boolean
    onStatusChange?: (orderId: string, status: StoreOrder['status']) => void
    fallbackError: string
  },
) {
  const { autoPoll = false, onStatusChange, fallbackError } = options
  const [state, setState] = useState<PaymentState>(() => stateFromOrder(order))
  const [config, setConfig] = useState<BakongPublicConfig | null>(null)
  const [merchantName, setMerchantName] = useState<string>()
  const [currency, setCurrency] = useState<PaymentCurrency>(() =>
    order.paymentQr ? order.paymentCurrency ?? 'USD' : preferredPaymentCurrency())
  const [now, setNow] = useState(() => Date.now())
  const [pollingEnabled, setPollingEnabled] = useState(autoPoll)
  const checking = useRef(false)
  const orderId = order.id

  const update = useCallback((patch: Partial<PaymentState>) => {
    setState((current) => ({ ...current, ...patch }))
  }, [])

  useEffect(() => {
    let active = true
    void loadBakongConfig().then((loaded) => {
      if (!active || !loaded) return
      setConfig(loaded)
      if (loaded.merchantName) setMerchantName((current) => current ?? loaded.merchantName)
      // Fall back if the saved preference is no longer offered.
      if (loaded.currencies?.length) {
        setCurrency((current) => loaded.currencies.includes(current) ? current : loaded.currencies[0])
      }
    })
    return () => { active = false }
  }, [])

  const currencies: PaymentCurrency[] = config?.currencies?.length ? config.currencies : ['USD']
  const expiryTime = state.expiresAt ? Date.parse(state.expiresAt) : Number.NaN
  const secondsLeft = Number.isFinite(expiryTime) ? Math.max(0, Math.ceil((expiryTime - now) / 1000)) : 0
  const qrActive = state.status === 'Awaiting payment' && Boolean(state.qr) && !state.expired && secondsLeft > 0
  const needsNewQr = state.status === 'Awaiting payment' && !qrActive

  /** Amount the customer will pay in the selected currency: exact from the QR, else an estimate. */
  const amount = qrActive && state.qrCurrency === currency && state.qrAmount !== undefined
    ? { value: state.qrAmount, estimated: false }
    : currency === 'KHR' && config
      ? { value: estimateRiel(order.total, config.khrPerUsd, config.khrRounding), estimated: true }
      : { value: order.total, estimated: false }

  // Tick once a second only while a countdown is visible.
  useEffect(() => {
    if (!qrActive) return
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [qrActive])

  const checkStatus = useCallback(async ({ silent = false, returned = false } = {}) => {
    if (checking.current) return
    checking.current = true
    if (!silent) update({ working: 'status', error: undefined })
    try {
      const result = await paymentsApi.checkStatus(orderId, !silent ? 'manual' : returned ? 'return' : undefined)
      update({
        status: result.status,
        expired: result.expired,
        attemptFailed: Boolean(result.attemptFailed),
        checksPaused: Boolean(result.checksPaused),
        paidAt: result.paidAt,
        ...(silent ? {} : { error: undefined }),
      })
      if (result.status !== 'Awaiting payment') onStatusChange?.(orderId, result.status)
    } catch (error) {
      // Background polls stay quiet; the next poll or the server reconciler will retry.
      if (!silent) update({ error: error instanceof Error ? error.message : fallbackError })
    } finally {
      checking.current = false
      if (!silent) update({ working: undefined })
    }
  }, [fallbackError, onStatusChange, orderId, update])

  const generateQr = useCallback(async (qrCurrency: PaymentCurrency = currency) => {
    update({ working: 'qr', error: undefined })
    try {
      const result = await paymentsApi.generateQr(orderId, qrCurrency)
      if (result.merchantName) setMerchantName(result.merchantName)
      setNow(Date.now())
      setPollingEnabled(true)
      update({
        qr: result.qr,
        reference: result.reference,
        expiresAt: result.expiresAt,
        deeplink: result.deeplink,
        qrCurrency: result.currency ?? qrCurrency,
        qrAmount: result.amount,
        expired: false,
        attemptFailed: false,
      })
    } catch (error) {
      update({ error: error instanceof Error ? error.message : fallbackError })
    } finally {
      update({ working: undefined })
    }
  }, [currency, fallbackError, orderId, update])

  /**
   * Switches the payment currency. If a QR is showing in the other currency, a new one is issued
   * right away; the previous QR stays valid until it expires, so a payment already in progress
   * is still recognised.
   */
  const selectCurrency = useCallback((next: PaymentCurrency) => {
    if (next === currency || state.working) return
    setCurrency(next)
    savePreferredCurrency(next)
    if (qrActive && state.qrCurrency !== next) void generateQr(next)
  }, [currency, generateQr, qrActive, state.qrCurrency, state.working])

  useEffect(() => {
    if (!pollingEnabled || !qrActive) return
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void checkStatus({ silent: true })
    }, POLL_INTERVAL_MS)
    // Ask Bakong right away when the payer switches back from their banking app. A quick glance at
    // another tab is not a payment: only returns after RETURN_MIN_AWAY_MS ask Bakong (each one
    // spends a request from the daily budget); shorter ones just read the order.
    let hiddenAt = document.visibilityState === 'hidden' ? Date.now() : 0
    const onVisible = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        return
      }
      const away = hiddenAt ? Date.now() - hiddenAt : 0
      hiddenAt = 0
      void checkStatus({ silent: true, returned: away >= RETURN_MIN_AWAY_MS })
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [checkStatus, pollingEnabled, qrActive])

  // One last check when the countdown runs out, in case the transfer landed at the last second.
  const wasActive = useRef(qrActive)
  useEffect(() => {
    if (wasActive.current && !qrActive && state.status === 'Awaiting payment' && pollingEnabled) {
      void checkStatus({ silent: true })
    }
    wasActive.current = qrActive
  }, [checkStatus, pollingEnabled, qrActive, state.status])

  return {
    ...state,
    merchantName,
    currency,
    currencies,
    amount,
    khrPerUsd: config?.khrPerUsd,
    secondsLeft,
    qrActive,
    needsNewQr,
    polling: pollingEnabled && qrActive,
    selectCurrency,
    generateQr,
    checkStatus,
  }
}
