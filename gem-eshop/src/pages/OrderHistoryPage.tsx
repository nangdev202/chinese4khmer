import { ArrowRight, PackageCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link, useSearchParams } from 'react-router-dom'
import { AccountPageFrame } from '../components/AccountPageFrame'
import type { StoreCustomer, StoreOrder } from '../types/store'
import { useLanguage } from '../useLanguage'
import { formatPrice } from '../utils/formatPrice'

type OrderHistoryPageProps = {
  orders: StoreOrder[]
  customer: StoreCustomer | null
}

export function OrderHistoryPage({ orders, customer }: OrderHistoryPageProps) {
  const { language, t } = useLanguage()
  const [searchParams] = useSearchParams()
  const createdOrderId = searchParams.get('created')
  const createdOrder = orders.find((order) => order.id === createdOrderId)
  const pendingOrderCount = orders.filter((order) => order.status === 'Awaiting payment').length
  const paidOrderTotal = orders
    .filter((order) => order.status === 'Paid')
    .reduce((total, order) => total + order.total, 0)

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
              const statusLabel = order.status === 'Paid'
                ? t('statusPaid')
                : order.status === 'Failed'
                  ? t('statusFailed')
                  : t('statusPending')
              const statusClass = order.status === 'Paid'
                ? 'order-status-paid'
                : order.status === 'Failed'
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
                  {order.paymentError ? (
                    <p className="order-demo-note form-error" role="alert">
                      {t('paymentUnavailable')}
                    </p>
                  ) : order.paymentQr ? (
                    <section className="order-payment-qr" aria-label={t('khqrPayment')}>
                      <QRCodeSVG
                        aria-label={`${t('khqrPayment')} ${t('orderNumber')} ${order.id}`}
                        includeMargin
                        level="M"
                        size={192}
                        value={order.paymentQr}
                      />
                      <div>
                        <b>{t('khqrPayment')}</b>
                        <span>{t('khqrDescription')}</span>
                        <small>
                          {t('paymentReferenceLabel')}: {order.paymentReference ?? order.id}
                        </small>
                      </div>
                    </section>
                  ) : (
                    <p className="order-demo-note">{t('demoPaymentNotice')}</p>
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
