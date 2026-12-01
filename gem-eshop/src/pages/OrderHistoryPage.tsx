import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, PackageCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link, useSearchParams } from 'react-router-dom'
import { AccountPageFrame } from '../components/AccountPageFrame'
import type { StoreCustomer, StoreOrder } from '../types/store'
import { useLanguage } from '../useLanguage'
import { formatPrice } from '../utils/formatPrice'
import { apiRequest } from '../utils/api'

type PaymentUiState = {
  status?: StoreOrder['status']
  qr?: string
  reference?: string
  expiresAt?: string
  expired?: boolean
  working?: 'qr' | 'status'
  error?: string
}

type OrderHistoryPageProps = {
  orders: StoreOrder[]
  customer: StoreCustomer | null
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
}

export function OrderHistoryPage({
  orders,
  customer,
  onPaymentStatusChange,
}: OrderHistoryPageProps) {
  const { language, t } = useLanguage()
  const [paymentUi, setPaymentUi] = useState<Record<string, PaymentUiState>>({})
  const [now, setNow] = useState<number | null>(null)
  const checkingOrders = useRef(new Set<string>())
  const [searchParams] = useSearchParams()
  const createdOrderId = searchParams.get('created')
  const createdOrder = orders.find((order) => order.id === createdOrderId)

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  const orderStatus = (order: StoreOrder) => paymentUi[order.id]?.status ?? order.status
  const pendingOrderCount = orders.filter((order) => orderStatus(order) === 'Awaiting payment').length
  const paidOrderTotal = orders
    .filter((order) => orderStatus(order) === 'Paid')
    .reduce((total, order) => total + order.total, 0)

  const updatePaymentUi = useCallback((orderId: string, update: Partial<PaymentUiState>) => {
    setPaymentUi((current) => ({
      ...current,
      [orderId]: { ...current[orderId], ...update },
    }))
  }, [])

  async function generatePaymentQr(orderId: string) {
    updatePaymentUi(orderId, { working: 'qr', error: undefined })
    try {
      const payment = await apiRequest<{
        qr: string
        reference: string
        expiresAt: string
      }>('/payments/bakong/qr', {
        method: 'POST',
        body: JSON.stringify({ orderId }),
      })
      updatePaymentUi(orderId, {
        qr: payment.qr,
        reference: payment.reference,
        expiresAt: payment.expiresAt,
        expired: false,
        working: undefined,
      })
    } catch (error) {
      updatePaymentUi(orderId, {
        working: undefined,
        error: error instanceof Error ? error.message : t('paymentUnavailable'),
      })
    }
  }

  const checkPaymentStatus = useCallback(async (orderId: string) => {
    if (checkingOrders.current.has(orderId)) return
    checkingOrders.current.add(orderId)
    updatePaymentUi(orderId, { working: 'status', error: undefined })
    try {
      const result = await apiRequest<{
        status: StoreOrder['status']
        expired: boolean
      }>('/payments/bakong/status', {
        method: 'POST',
        body: JSON.stringify({ orderId }),
      })
      updatePaymentUi(orderId, { status: result.status, expired: result.expired })
      onPaymentStatusChange(orderId, result.status)
    } catch (error) {
      updatePaymentUi(orderId, {
        error: error instanceof Error ? error.message : t('paymentUnavailable'),
      })
    } finally {
      checkingOrders.current.delete(orderId)
      updatePaymentUi(orderId, { working: undefined })
    }
  }, [onPaymentStatusChange, t, updatePaymentUi])

  const activePayment = createdOrderId ? paymentUi[createdOrderId] : undefined
  const activeOrderStatus = createdOrder ? orderStatus(createdOrder) : undefined
  const activeQr = activePayment?.qr ?? createdOrder?.paymentQr
  const activeExpiresAt = activePayment?.expiresAt ?? createdOrder?.paymentExpiresAt
  const activeExpiryTime = activeExpiresAt ? Date.parse(activeExpiresAt) : Number.NaN

  useEffect(() => {
    if (
      !createdOrderId ||
      activeOrderStatus !== 'Awaiting payment' ||
      !activeQr ||
      activePayment?.expired ||
      !Number.isFinite(activeExpiryTime) ||
      activeExpiryTime <= Date.now()
    ) {
      return
    }

    const interval = window.setInterval(() => {
      if (Date.now() >= activeExpiryTime) {
        window.clearInterval(interval)
        return
      }
      void checkPaymentStatus(createdOrderId)
    }, 10_000)
    return () => window.clearInterval(interval)
  }, [
    activeExpiryTime,
    activeOrderStatus,
    activePayment?.expired,
    activeQr,
    checkPaymentStatus,
    createdOrderId,
  ])

  return (
    <AccountPageFrame>
      <section className="orders-page page-width">
        <div className="orders-heading">
          <div>
            <span className="eyebrow section-eyebrow">{t('orderHistory')}</span>
            <h1>{t('ordersTitle')}</h1>
            <p>{customer?.email ?? t('ordersDescription')}</p>
          </div>
          <Link className="button button-dark" to="/">
            {t('startShopping')} <ArrowRight size={16} />
          </Link>
        </div>
        {createdOrder && (
          <div className="order-success" role="status">
            <PackageCheck size={22} />
            <span>
              <b>{t('orderSuccessTitle')}</b>
              <small>{t('orderSuccessDescription')}</small>
            </span>
          </div>
        )}
        {orders.length > 0 && (
          <section className="orders-summary" aria-label={t('orderSummary')}>
            <article><span>{t('ordersTotalCount')}</span><strong>{orders.length}</strong></article>
            <article><span>{t('ordersAwaitingCount')}</span><strong>{pendingOrderCount}</strong></article>
            <article><span>{t('ordersPaidTotal')}</span><strong>{formatPrice(paidOrderTotal)}</strong></article>
          </section>
        )}
        {orders.length ? (
          <div className="order-list">
            {orders.map((order) => {
              const payment = paymentUi[order.id]
              const status = orderStatus(order)
              const qr = payment?.qr ?? order.paymentQr
              const reference = payment?.reference ?? order.paymentReference
              const expiresAt = payment?.expiresAt ?? order.paymentExpiresAt
              const expiryTime = expiresAt ? Date.parse(expiresAt) : Number.NaN
              const qrExpired = payment?.expired === true || Boolean(
                qr && (!Number.isFinite(expiryTime) || (now !== null && expiryTime <= now)),
              )
              const needsNewQr = status === 'Awaiting payment' &&
                (!qr || !expiresAt || qrExpired)
              const statusLabel = status === 'Paid'
                ? t('statusPaid')
                : status === 'Failed'
                  ? t('statusFailed')
                  : t('statusPending')
              const statusClass = status === 'Paid'
                ? 'order-status-paid'
                : status === 'Failed'
                  ? 'order-status-failed'
                  : 'order-status-pending'

              return (
                <article className="order-card" key={order.id}>
                  <div className="order-card-top">
                    <div>
                      <span className="order-number-label">{t('orderNumber')}</span>
                      <b>{order.id}</b>
                    </div>
                    <span
                      aria-label={`${t('orderStatus')}: ${statusLabel}`}
                      className={`order-status ${statusClass}`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                  <div className="order-card-details">
                    <span><small>{t('fullName')}</small><b>{order.name}</b></span>
                    <span><small>{t('email')}</small><b>{order.email}</b></span>
                    <span><small>{t('orderDate')}</small><b>
                      {new Intl.DateTimeFormat(language === 'km' ? 'km-KH' : 'en-US', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(order.createdAt))}
                    </b></span>
                    <span><small>{t('orderItems')}</small><b>{order.itemCount}</b></span>
                    <span><small>{t('orderTotal')}</small><b>{formatPrice(order.total)}</b></span>
                  </div>
                  {status === 'Awaiting payment' && (
                    <section className="order-payment-qr" aria-label={t('khqrPayment')}>
                      {qr && expiresAt && !qrExpired ? (
                        <QRCodeSVG
                          aria-label={`${t('khqrPayment')} ${t('orderNumber')} ${order.id}`}
                          includeMargin
                          level="M"
                          size={192}
                          value={qr}
                        />
                      ) : (
                        <p className="order-demo-note">
                          {qr ? t('paymentQrExpired') : order.paymentError
                            ? t('paymentUnavailable')
                            : t('demoPaymentNotice')}
                        </p>
                      )}
                      <div>
                        <b>{t('khqrPayment')}</b>
                        {qr && expiresAt && !qrExpired && (
                          <>
                            <span>{t('khqrDescription')}</span>
                            {order.id === createdOrderId && (
                              <small>{t('paymentAutoCheckNotice')}</small>
                            )}
                          </>
                        )}
                        {reference && (
                          <small>{t('paymentReferenceLabel')}: {reference}</small>
                        )}
                        {payment?.error && (
                          <span className="form-error" role="alert">{payment.error}</span>
                        )}
                        <button
                          className="button button-dark"
                          disabled={!customer || Boolean(payment?.working)}
                          onClick={() => needsNewQr
                            ? void generatePaymentQr(order.id)
                            : void checkPaymentStatus(order.id)}
                          type="button"
                        >
                          {payment?.working === 'qr'
                            ? t('generatingPaymentQr')
                            : payment?.working === 'status'
                              ? t('checkingPaymentStatus')
                              : needsNewQr
                                ? qr ? t('refreshPaymentQr') : t('generatePaymentQr')
                                : t('checkPaymentStatus')}
                        </button>
                      </div>
                    </section>
                  )}
                </article>
              )
            })}
          </div>
        ) : (
          <div className="account-card utility-empty">
            <span className="empty-bag"><PackageCheck size={24} /></span>
            <h2>{t('noOrdersTitle')}</h2>
            <p>{t('noOrdersDescription')}</p>
            <Link className="button button-dark" to="/">
              {t('startShopping')} <ArrowRight size={16} />
            </Link>
          </div>
        )}
        <p className="orders-storage-note">{t('guestOrdersNotice')}</p>
      </section>
    </AccountPageFrame>
  )
}
