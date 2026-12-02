import { useCallback, useEffect, useRef, useState } from 'react'
import { paymentsApi } from '../api'
import type { StoreOrder } from '../types/store'

const POLL_INTERVAL_MS = 5_000
/** Hosted payments (Stripe, Telegram) are polled for at most this long after the page opens. */
const POLL_WINDOW_MS = 30 * 60 * 1000

/**
 * Status of an order paid outside the page (Stripe Checkout, Telegram). Polls the API while the
 * tab is visible so the page flips to "Paid" as soon as the provider confirms the payment.
 */
export function useOrderPaymentStatus(
  order: StoreOrder,
  options: { autoPoll: boolean; onStatusChange?: (orderId: string, status: StoreOrder['status']) => void },
) {
  const { autoPoll, onStatusChange } = options
  const [status, setStatus] = useState(order.status)
  const [paidAt, setPaidAt] = useState(order.paidAt)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string>()
  const [polling, setPolling] = useState(autoPoll)
  const busy = useRef(false)
  const startedAt = useRef(0)
  const orderId = order.id

  const check = useCallback(async ({ silent = false } = {}) => {
    if (busy.current) return
    busy.current = true
    if (!silent) {
      setChecking(true)
      setError(undefined)
    }
    try {
      const result = await paymentsApi.checkStatus(orderId, silent ? undefined : 'manual')
      setStatus(result.status)
      setPaidAt(result.paidAt)
      if (result.status !== 'Awaiting payment') {
        setPolling(false)
        onStatusChange?.(orderId, result.status)
      }
    } catch (requestError) {
      if (!silent) setError(requestError instanceof Error ? requestError.message : undefined)
    } finally {
      busy.current = false
      if (!silent) setChecking(false)
    }
  }, [onStatusChange, orderId])

  const startPolling = useCallback(() => {
    startedAt.current = Date.now()
    setPolling(true)
  }, [])

  useEffect(() => {
    if (!polling || status !== 'Awaiting payment') return
    if (!startedAt.current) startedAt.current = Date.now()
    const tick = () => {
      if (Date.now() - startedAt.current > POLL_WINDOW_MS) {
        setPolling(false)
        return
      }
      if (document.visibilityState === 'visible') void check({ silent: true })
    }
    tick()
    const interval = window.setInterval(tick, POLL_INTERVAL_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [check, polling, status])

  return { status, paidAt, checking, error, polling: polling && status === 'Awaiting payment', check, startPolling }
}
