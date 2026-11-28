import { ArrowRight, PackageCheck } from 'lucide-react'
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
        {orders.length ? (
          <div className="order-list">
            {orders.map((order) => (
              <article className="order-card" key={order.id}>
                <div className="order-card-top">
                  <div>
                    <span className="order-number-label">{t('orderNumber')}</span>
                    <b>{order.id}</b>
                  </div>
                  <span
                    aria-label={`${t('orderStatus')}: ${t('awaitingPayment')}`}
                    className="order-status"
                  >
                    {t('awaitingPayment')}
                  </span>
                </div>
                <div className="order-card-details">
                  <span><small>{t('fullName')}</small><b>{order.name}</b></span>
                  <span><small>{t('orderDate')}</small><b>
                    {new Intl.DateTimeFormat(language === 'km' ? 'km-KH' : 'en-US', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(order.createdAt))}
                  </b></span>
                  <span><small>{t('orderItems')}</small><b>{order.itemCount}</b></span>
                  <span><small>{t('orderTotal')}</small><b>{formatPrice(order.total)}</b></span>
                </div>
                <p className="order-demo-note">{t('demoPaymentNotice')}</p>
              </article>
            ))}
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
