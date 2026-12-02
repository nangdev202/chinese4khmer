import { Clock3, ExternalLink, RefreshCw } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useBakongPayment } from '../../hooks/useBakongPayment'
import type { StoreOrder } from '../../types/store'
import { useLanguage } from '../../i18n'
import { formatMoney, formatPrice } from '../../utils/formatPrice'
import { PaymentResult } from './PaymentResult'

type KhqrPaymentPanelProps = {
  order: StoreOrder
  /** Disables actions, e.g. when the session has expired. */
  disabled?: boolean
  /** Poll Bakong automatically right away (otherwise only after the customer generates a QR). */
  autoPoll?: boolean
  qrSize?: number
  onStatusChange?: (orderId: string, status: StoreOrder['status']) => void
}

function formatCountdown(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

/** KHQR card (per the NBC KHQR guideline layout) plus status, countdown, and actions for one order. */
export function KhqrPaymentPanel({
  order,
  disabled = false,
  autoPoll = false,
  qrSize = 200,
  onStatusChange,
}: KhqrPaymentPanelProps) {
  const { t } = useLanguage()
  const payment = useBakongPayment(order, {
    autoPoll,
    onStatusChange,
    fallbackError: t('paymentUnavailable'),
  })

  if (payment.status !== 'Awaiting payment') {
    return <PaymentResult paidAt={payment.paidAt} status={payment.status} />
  }

  const merchantName = payment.merchantName ?? 'GEMCambo'
  const actionLabel = payment.working === 'qr'
    ? t('generatingPaymentQr')
    : payment.working === 'status'
      ? t('checkingPaymentStatus')
      : payment.needsNewQr
        ? payment.qr ? t('refreshPaymentQr') : t('generatePaymentQr')
        : t('checkPaymentStatus')

  const showCurrencyPicker = payment.currencies.length > 1
  const amountLabel = `${payment.amount.estimated ? '≈ ' : ''}${formatMoney(payment.amount.value, payment.currency)}`

  return (
    <section className="khqr-payment" aria-label={t('khqrPayment')}>
      {showCurrencyPicker && (
        <div className="khqr-currency" role="radiogroup" aria-label={t('payInCurrency')}>
          <span className="khqr-currency-label">{t('payInCurrency')}</span>
          <div className="khqr-currency-options">
            {payment.currencies.map((code) => (
              <button
                aria-checked={payment.currency === code}
                className={`khqr-currency-option${payment.currency === code ? ' is-active' : ''}`}
                disabled={disabled || Boolean(payment.working)}
                key={code}
                onClick={() => payment.selectCurrency(code)}
                role="radio"
                type="button"
              >
                <span className="khqr-currency-symbol" aria-hidden="true">{code === 'KHR' ? '៛' : '$'}</span>
                {code === 'KHR' ? t('currencyKhr') : t('currencyUsd')}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="khqr-card" aria-hidden={!payment.qrActive}>
        <div className="khqr-card-header">
          <img alt="KHQR" src="/images/KHQR_Logo.png" />
        </div>
        <div className="khqr-card-merchant">
          <span>{merchantName}</span>
          <strong>
            {amountLabel} <small>{payment.currency}</small>
          </strong>
        </div>
        <div className="khqr-card-qr">
          {payment.qrActive && payment.qr ? (
            <QRCodeSVG
              aria-label={`${t('khqrPayment')} ${t('orderNumber')} ${order.id}`}
              level="M"
              size={qrSize}
              value={payment.qr}
            />
          ) : (
            <div className="khqr-card-placeholder" style={{ width: qrSize, height: qrSize }}>
              <RefreshCw size={26} />
              <span>
                {payment.attemptFailed
                  ? t('paymentAttemptFailed')
                  : payment.qr ? t('paymentQrExpired') : t('paymentQrNotReady')}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="khqr-payment-info">
        <b>{t('khqrScanToPay')}</b>
        {payment.qrActive && (
          <>
            <span className={`khqr-countdown${payment.secondsLeft <= 60 ? ' khqr-countdown-urgent' : ''}`}>
              <Clock3 size={15} />
              {t('paymentExpiresIn', { time: formatCountdown(payment.secondsLeft) })}
            </span>
            {payment.checksPaused && (
              <small className="hosted-payment-note" role="status">{t('paymentChecksPaused')}</small>
            )}
            {payment.polling && (
              <small className="khqr-polling">
                <span className="khqr-polling-dot" aria-hidden="true" />
                {t('paymentAutoCheckNotice')}
              </small>
            )}
            {payment.deeplink && (
              <a
                className="button khqr-deeplink"
                href={payment.deeplink}
                rel="noopener noreferrer"
                target="_blank"
              >
                {t('openInBankingApp')} <ExternalLink size={15} />
              </a>
            )}
          </>
        )}
        <small>{t('orderNumber')}: {order.id}</small>
        <small>{t('orderTotal')}: {formatPrice(order.total)}</small>
        {payment.currency === 'KHR' && payment.khrPerUsd && (
          <small className="khqr-rate">
            {t('exchangeRateNote', { rate: payment.khrPerUsd.toLocaleString('en-US') })}
            {payment.amount.estimated && ` ${t('khrEstimateNote')}`}
          </small>
        )}
        {payment.reference && <small>{t('paymentReferenceLabel')}: {payment.reference}</small>}
        {payment.error && <span className="form-error" role="alert">{payment.error}</span>}
        <button
          className={payment.needsNewQr ? 'button button-dark' : 'button khqr-secondary-action'}
          disabled={disabled || Boolean(payment.working)}
          onClick={() => payment.needsNewQr ? void payment.generateQr() : void payment.checkStatus()}
          type="button"
        >
          {actionLabel}
        </button>
      </div>
    </section>
  )
}
