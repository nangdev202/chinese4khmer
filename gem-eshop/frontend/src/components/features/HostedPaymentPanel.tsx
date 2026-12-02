import { useState } from 'react'
import { CreditCard, ExternalLink, Send } from 'lucide-react'
import { paymentsApi } from '../../api'
import { useOrderPaymentStatus } from '../../hooks/useOrderPaymentStatus'
import { useLanguage } from '../../i18n'
import type { StoreOrder } from '../../types/store'
import { formatPrice } from '../../utils/formatPrice'
import { PaymentResult } from './PaymentResult'

type HostedPaymentPanelProps = {
  method: 'card' | 'telegram'
  order: StoreOrder
  disabled?: boolean
  autoPoll?: boolean
  /** Telegram: Stars per USD, to show the price in Stars before the invoice exists. */
  starsPerUsd?: number
  /** True when the customer came back from Stripe by pressing "Back" / cancel. */
  cancelled?: boolean
  onStatusChange?: (orderId: string, status: StoreOrder['status']) => void
}

/** Card (Stripe Checkout) and Telegram payments: both are paid on the provider's own page. */
export function HostedPaymentPanel({
  method,
  order,
  disabled = false,
  autoPoll = false,
  starsPerUsd,
  cancelled = false,
  onStatusChange,
}: HostedPaymentPanelProps) {
  const { t } = useLanguage()
  const payment = useOrderPaymentStatus(order, { autoPoll, onStatusChange })
  const [invoice, setInvoice] = useState<{ url: string; amount?: number; currency?: string } | null>(
    method === 'telegram' && order.paymentUrl ? { url: order.paymentUrl } : null,
  )
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string>()

  if (payment.status !== 'Awaiting payment') return <PaymentResult paidAt={payment.paidAt} status={payment.status} />

  async function payByCard() {
    setWorking(true)
    setError(undefined)
    try {
      const { url } = await paymentsApi.stripeCheckout(order.id)
      window.location.assign(url)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('paymentUnavailable'))
      setWorking(false)
    }
  }

  async function createTelegramInvoice() {
    setWorking(true)
    setError(undefined)
    try {
      const created = await paymentsApi.telegramInvoice(order.id)
      setInvoice(created)
      payment.startPolling()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('paymentUnavailable'))
    } finally {
      setWorking(false)
    }
  }

  const stars = invoice?.currency === 'XTR' && invoice.amount
    ? invoice.amount
    : starsPerUsd ? Math.max(1, Math.ceil(order.total * starsPerUsd)) : undefined

  return (
    <section className="hosted-payment" aria-label={method === 'card' ? t('cardPayment') : t('telegramPayment')}>
      <div className={`hosted-payment-icon hosted-payment-icon-${method}`} aria-hidden="true">
        {method === 'card' ? <CreditCard size={26} /> : <Send size={24} />}
      </div>
      <div className="hosted-payment-body">
        <b>{method === 'card' ? t('cardPayment') : t('telegramPayment')}</b>
        <span className="hosted-payment-amount">
          {method === 'telegram' && stars
            ? <>⭐ {stars.toLocaleString('en-US')} <small>Stars · ≈ {formatPrice(order.total)}</small></>
            : formatPrice(order.total)}
        </span>
        <small>{method === 'card' ? t('cardPaymentHelp') : t('telegramPaymentHelp')}</small>
        {cancelled && method === 'card' && <small className="hosted-payment-note">{t('cardPaymentCancelled')}</small>}
        {payment.polling && (
          <small className="khqr-polling">
            <span className="khqr-polling-dot" aria-hidden="true" />
            {t('paymentAutoCheckNotice')}
          </small>
        )}
        {(error || payment.error) && <span className="form-error" role="alert">{error ?? payment.error}</span>}
        <div className="hosted-payment-actions">
          {method === 'card' ? (
            <button className="button button-dark" disabled={disabled || working} onClick={() => void payByCard()} type="button">
              <CreditCard size={16} /> {working ? t('redirectingToPayment') : t('payByCard')}
            </button>
          ) : invoice ? (
            <a
              className="button hosted-payment-telegram"
              href={invoice.url}
              onClick={() => payment.startPolling()}
              rel="noopener noreferrer"
              target="_blank"
            >
              <Send size={16} /> {t('openTelegramToPay')} <ExternalLink size={14} />
            </a>
          ) : (
            <button className="button hosted-payment-telegram" disabled={disabled || working} onClick={() => void createTelegramInvoice()} type="button">
              <Send size={16} /> {working ? t('creatingInvoice') : t('payWithTelegram')}
            </button>
          )}
          <button
            className="button khqr-secondary-action"
            disabled={disabled || payment.checking}
            onClick={() => void payment.check()}
            type="button"
          >
            {payment.checking ? t('checkingPaymentStatus') : t('checkPaymentStatus')}
          </button>
        </div>
      </div>
    </section>
  )
}
