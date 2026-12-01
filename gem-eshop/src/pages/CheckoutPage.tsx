import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link } from 'react-router-dom'
import { AccountPageFrame } from '../components/AccountPageFrame'
import type { CartItem, StoreCustomer, StoreOrder } from '../types/store'
import { useLanguage } from '../useLanguage'
import { apiRequest } from '../utils/api'
import { formatPrice } from '../utils/formatPrice'

type CheckoutPaymentState = {
  status?: StoreOrder['status']
  qr?: string
  reference?: string
  expiresAt?: string
  expired?: boolean
  working?: 'qr' | 'status'
  error?: string
}

type CheckoutPageProps = {
  items: CartItem[]
  customer: StoreCustomer | null
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
  onPlaceOrder: (name: string, email: string, items: CartItem[]) => Promise<StoreOrder>
}

type DeliveryDetails = {
  playerId: string
  zoneId: string
}

function getDeliveryDetails(playerId?: string): DeliveryDetails {
  const mobileLegendsIds = playerId?.match(/^(\d+)\((\d+)\)$/)
  if (mobileLegendsIds) return { playerId: mobileLegendsIds[1], zoneId: mobileLegendsIds[2] }
  return { playerId: playerId ?? '', zoneId: '' }
}

export function CheckoutPage({
  items,
  customer,
  onPaymentStatusChange,
  onPlaceOrder,
}: CheckoutPageProps) {
  const { t, categoryLabel, productName } = useLanguage()
  const [name, setName] = useState(customer?.name ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const [deliveryDetails, setDeliveryDetails] = useState<Record<number, DeliveryDetails>>(() =>
    Object.fromEntries(items.map((item, index) => [index, getDeliveryDetails(item.playerId)])),
  )
  const [deliveryError, setDeliveryError] = useState('')
  const [placedOrder, setPlacedOrder] = useState<StoreOrder | null>(null)
  const [payment, setPayment] = useState<CheckoutPaymentState>({})
  const [now, setNow] = useState<number | null>(null)
  const checkingPayment = useRef(false)
  const total = items.reduce((sum, item) => sum + item.product.price, 0)

  const updatePayment = useCallback((update: Partial<CheckoutPaymentState>) => {
    setPayment((current) => ({ ...current, ...update }))
  }, [])

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  const paymentStatus = payment.status ?? placedOrder?.status
  const paymentQr = payment.qr ?? placedOrder?.paymentQr
  const paymentReference = payment.reference ?? placedOrder?.paymentReference
  const paymentExpiresAt = payment.expiresAt ?? placedOrder?.paymentExpiresAt
  const paymentExpiryTime = paymentExpiresAt ? Date.parse(paymentExpiresAt) : Number.NaN
  const qrExpired = payment.expired === true || Boolean(
    paymentQr && (
      !Number.isFinite(paymentExpiryTime) ||
      (now !== null && paymentExpiryTime <= now)
    ),
  )
  const needsNewQr = paymentStatus === 'Awaiting payment' &&
    (!paymentQr || !paymentExpiresAt || qrExpired)

  const checkPaymentStatus = useCallback(async () => {
    if (!placedOrder || checkingPayment.current) return
    checkingPayment.current = true
    updatePayment({ working: 'status', error: undefined })
    try {
      const result = await apiRequest<{
        status: StoreOrder['status']
        expired: boolean
      }>('/payments/bakong/status', {
        method: 'POST',
        body: JSON.stringify({ orderId: placedOrder.id }),
      })
      updatePayment({ status: result.status, expired: result.expired })
      onPaymentStatusChange(placedOrder.id, result.status)
    } catch (error) {
      updatePayment({
        error: error instanceof Error ? error.message : t('paymentUnavailable'),
      })
    } finally {
      checkingPayment.current = false
      updatePayment({ working: undefined })
    }
  }, [onPaymentStatusChange, placedOrder, t, updatePayment])

  async function generatePaymentQr() {
    if (!placedOrder || !customer) return
    updatePayment({ working: 'qr', error: undefined })
    try {
      const result = await apiRequest<{
        qr: string
        reference: string
        expiresAt: string
      }>('/payments/bakong/qr', {
        method: 'POST',
        body: JSON.stringify({ orderId: placedOrder.id }),
      })
      updatePayment({
        qr: result.qr,
        reference: result.reference,
        expiresAt: result.expiresAt,
        expired: false,
      })
    } catch (error) {
      updatePayment({
        error: error instanceof Error ? error.message : t('paymentUnavailable'),
      })
    } finally {
      updatePayment({ working: undefined })
    }
  }

  useEffect(() => {
    if (
      !placedOrder ||
      paymentStatus !== 'Awaiting payment' ||
      !paymentQr ||
      payment.expired ||
      !Number.isFinite(paymentExpiryTime) ||
      paymentExpiryTime <= Date.now()
    ) {
      return
    }

    const interval = window.setInterval(() => {
      if (Date.now() >= paymentExpiryTime) {
        window.clearInterval(interval)
        return
      }
      void checkPaymentStatus()
    }, 10_000)
    return () => window.clearInterval(interval)
  }, [
    checkPaymentStatus,
    payment.expired,
    paymentExpiryTime,
    payment.qr,
    paymentStatus,
    paymentQr,
    placedOrder,
  ])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDeliveryError('')
    const invalidTopup = items.findIndex((item, index) => {
      if (item.product.category !== 'Top-up') return false
      const details = deliveryDetails[index] ?? getDeliveryDetails(item.playerId)
      if (!details.playerId.trim()) return true
      return item.product.id === 'mlbb-kh' &&
        (!/^\d+$/.test(details.playerId.trim()) || !/^\d+$/.test(details.zoneId.trim()))
    })
    if (invalidTopup !== -1) {
      setDeliveryError(
        items[invalidTopup].product.id === 'mlbb-kh'
          ? t('enterMlbbIdsToContinue')
          : t('enterPlayerIdToContinue'),
      )
      return
    }

    const orderItems = items.map((item, index) => {
      if (item.product.category !== 'Top-up') return item
      const details = deliveryDetails[index] ?? getDeliveryDetails(item.playerId)
      return {
        ...item,
        playerId: item.product.id === 'mlbb-kh'
          ? `${details.playerId.trim()}(${details.zoneId.trim()})`
          : details.playerId.trim(),
      }
    })
    try {
      const order = await onPlaceOrder(name.trim(), email.trim(), orderItems)
      setPlacedOrder(order)
      setPayment({
        status: order.status,
        qr: order.paymentQr,
        reference: order.paymentReference,
        expiresAt: order.paymentExpiresAt,
        expired: false,
        error: order.paymentError,
      })
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Unable to place order')
    }
  }

  return (
    <AccountPageFrame>
      {placedOrder ? (
        <div className="checkout-layout page-width">
          <section className="account-card checkout-card">
            <span className="eyebrow section-eyebrow">{t('khqrPayment')}</span>
            <h1>{t('orderSuccessTitle')}</h1>
            {paymentStatus === 'Awaiting payment' && (
              <section className="order-payment-qr" aria-label={t('khqrPayment')}>
                {paymentQr && paymentExpiresAt && !qrExpired ? (
                  <QRCodeSVG
                    aria-label={`${t('khqrPayment')} ${t('orderNumber')} ${placedOrder.id}`}
                    includeMargin
                    level="M"
                    size={220}
                    value={paymentQr}
                  />
                ) : (
                  <p className="order-demo-note">
                    {paymentQr ? t('paymentQrExpired') : t('paymentUnavailable')}
                  </p>
                )}
                <div>
                  <b>{t('khqrPayment')} · {t('statusPending')}</b>
                  {paymentQr && paymentExpiresAt && !qrExpired && (
                    <>
                      <span>{t('khqrDescription')}</span>
                      <small>{t('paymentAutoCheckNotice')}</small>
                    </>
                  )}
                  <small>{t('orderNumber')}: {placedOrder.id}</small>
                  <small>{t('orderTotal')}: {formatPrice(placedOrder.total)}</small>
                  {paymentReference && (
                    <small>{t('paymentReferenceLabel')}: {paymentReference}</small>
                  )}
                  {payment.error && <span className="form-error" role="alert">{payment.error}</span>}
                  <button
                    className="button button-dark"
                    disabled={!customer || Boolean(payment.working)}
                    onClick={() => needsNewQr
                      ? void generatePaymentQr()
                      : void checkPaymentStatus()}
                    type="button"
                  >
                    {payment.working === 'qr'
                      ? t('generatingPaymentQr')
                      : payment.working === 'status'
                        ? t('checkingPaymentStatus')
                        : needsNewQr
                          ? paymentQr ? t('refreshPaymentQr') : t('generatePaymentQr')
                          : t('checkPaymentStatus')}
                  </button>
                </div>
              </section>
            )}
            {paymentStatus === 'Paid' && (
              <p className="order-success" role="status">{t('statusPaid')}</p>
            )}
            {paymentStatus === 'Failed' && (
              <p className="form-error" role="alert">{t('statusFailed')}</p>
            )}
          </section>
          <aside className="account-card checkout-summary">
            <h2>{t('orderSummary')}</h2>
            <p>{t('orderNumber')}: <b>{placedOrder.id}</b></p>
            <div className="checkout-total">
              <span>{t('orderTotal')}</span>
              <b>{formatPrice(placedOrder.total)}</b>
            </div>
            <p className="checkout-security"><ShieldCheck size={15} /> {t('secureCheckout')}</p>
            <Link
              className="checkout-back-link"
              to={`/orders?created=${encodeURIComponent(placedOrder.id)}`}
            >
              {t('orderHistory')} <ArrowRight size={14} />
            </Link>
          </aside>
        </div>
      ) : items.length === 0 ? (
        <section className="utility-empty account-card">
          <span className="eyebrow section-eyebrow">{t('checkoutTitle')}</span>
          <h1>{t('checkoutEmptyTitle')}</h1>
          <p>{t('checkoutEmptyDescription')}</p>
          <Link className="button button-dark" to="/">
            <ArrowLeft size={16} /> {t('startShopping')}
          </Link>
        </section>
      ) : (
        <div className="checkout-layout page-width">
          <section className="account-card checkout-card">
            <span className="eyebrow section-eyebrow">{t('checkoutTitle')}</span>
            <h1>{t('checkoutTitle')}</h1>
            <p className="account-description">{t('checkoutDescription')}</p>
            <form className="account-form" onSubmit={handleSubmit}>
              <h2 className="checkout-subheading">{t('deliveryDetails')}</h2>
              <label className="form-field">
                <span>{t('fullName')}</span>
                <input
                  autoComplete="name"
                  className="plain-form-input"
                  onChange={(event) => setName(event.target.value)}
                  required
                  value={name}
                />
              </label>
              <label className="form-field">
                <span>{t('email')}</span>
                <input
                  autoComplete="email"
                  className="plain-form-input"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </label>
              {items.map((item, index) => item.product.category === 'Top-up' && (
                <section className="checkout-delivery-group" key={`${item.product.id}-${index}`}>
                  <h2>{productName(item.product)} — {t('deliveryDetails')}</h2>
                  <label className="form-field">
                    <span>{t('playerId')}</span>
                    <input
                      autoComplete="off"
                      className="plain-form-input"
                      onChange={(event) => {
                        setDeliveryDetails((current) => ({
                          ...current,
                          [index]: {
                            ...(current[index] ?? getDeliveryDetails(item.playerId)),
                            playerId: event.target.value,
                          },
                        }))
                      }}
                      required
                      value={deliveryDetails[index]?.playerId ?? ''}
                    />
                  </label>
                  {item.product.id === 'mlbb-kh' && (
                    <label className="form-field">
                      <span>{t('zoneId')}</span>
                      <input
                        autoComplete="off"
                        className="plain-form-input"
                        onChange={(event) => {
                          setDeliveryDetails((current) => ({
                            ...current,
                            [index]: {
                              ...(current[index] ?? getDeliveryDetails(item.playerId)),
                              zoneId: event.target.value,
                            },
                          }))
                        }}
                        required
                        value={deliveryDetails[index]?.zoneId ?? ''}
                      />
                    </label>
                  )}
                </section>
              ))}
              {deliveryError && <p className="form-error" role="alert">{deliveryError}</p>}
              <fieldset className="payment-choice">
                <legend>{t('paymentMethod')}</legend>
                <label>
                  <input defaultChecked name="payment" type="radio" value="khqr" />
                  <span className="khqr-mark">KH<span>QR</span></span>
                  <span><b>{t('khqrPayment')}</b><small>{t('khqrDescription')}</small></span>
                </label>
              </fieldset>
              <p className="demo-notice">{t('paymentQrAfterOrderNotice')}</p>
              <button className="button button-dark account-submit" type="submit">
                {t('placeOrder')} <ArrowRight size={16} />
              </button>
            </form>
          </section>
          <aside className="account-card checkout-summary">
            <h2>{t('orderSummary')}</h2>
            <ul>
              {items.map((item, index) => (
                <li key={`${item.product.id}-${index}`}>
                  <span>
                    <b>{productName(item.product)}</b>
                    <small>
                      {[item.optionName, item.playerId ? `${t('playerId')}: ${item.playerId}` : categoryLabel(item.product.category)]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <strong>{formatPrice(item.product.price)}</strong>
                </li>
              ))}
            </ul>
            <div className="checkout-total">
              <span>{t('subtotal')}</span>
              <b>{formatPrice(total)}</b>
            </div>
            <p className="checkout-security"><ShieldCheck size={15} /> {t('secureCheckout')}</p>
            <Link className="checkout-back-link" to="/"><ArrowLeft size={14} /> {t('backToStore')}</Link>
          </aside>
        </div>
      )}
    </AccountPageFrame>
  )
}
