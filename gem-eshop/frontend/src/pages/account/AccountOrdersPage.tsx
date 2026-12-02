import { ArrowRight, PackageCheck } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { OrderPaymentPanel } from '../../components/features/OrderPaymentPanel'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, StatCard } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useSession } from '../../app/sessionContext'
import type { StoreOrder } from '../../types/store'
import { useLanguage } from '../../i18n'
import { formatPrice } from '../../utils/formatPrice'
import { formatDateTime } from '../../utils/format'
import { orderStatusKey } from './accountLabels'

type AccountOrdersPageProps = {
  orders: StoreOrder[]
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
}

export function AccountOrdersPage({ orders, onPaymentStatusChange }: AccountOrdersPageProps) {
  const { language, t } = useLanguage()
  const { customer } = useSession()
  const [searchParams] = useSearchParams()
  const createdOrderId = searchParams.get('created')
  const cardCancelled = searchParams.get('payment') === 'card' && searchParams.get('cancelled') === '1'
  const createdOrder = orders.find((order) => order.id === createdOrderId)
  const locale = language === 'km' ? 'km-KH' : 'en-US'

  const pendingOrderCount = orders.filter((order) => order.status === 'Awaiting payment').length
  const paidOrderTotal = orders
    .filter((order) => order.status === 'Paid' && order.orderType !== 'wallet_topup')
    .reduce((total, order) => total + order.total, 0)

  return (
    <>
      <PanelHeader
        actions={<Link className="panel-button" to="/">{t('startShopping')} <ArrowRight size={14} aria-hidden="true" /></Link>}
        description={customer?.email ?? t('ordersDescription')}
        title={t('ordersTitle')}
      />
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
        <section className="panel-stats panel-stats-3" aria-label={t('orderSummary')}>
          <StatCard label={t('ordersTotalCount')} value={orders.length} />
          <StatCard label={t('ordersAwaitingCount')} value={pendingOrderCount} />
          <StatCard label={t('ordersPaidTotal')} value={formatPrice(paidOrderTotal)} />
        </section>
      )}
      {orders.length ? (
        <div className="account-order-list">
          {orders.map((order) => (
            <article className="panel-card account-order" key={order.id}>
              <div className="account-order-top">
                <div>
                  <span className="panel-muted">{t('orderNumber')}</span>
                  <b>#{order.id}</b>
                </div>
                <StatusBadge label={t(orderStatusKey[order.status])} status={order.status} />
              </div>
              <dl className="account-order-details">
                <div><dt>{t('orderDate')}</dt><dd>{formatDateTime(order.createdAt, locale)}</dd></div>
                <div><dt>{t('orderItems')}</dt><dd>{order.orderType === 'wallet_topup' ? t('walletTopupPayment') : order.itemCount}</dd></div>
                <div><dt>{t('orderTotal')}</dt><dd>{formatPrice(order.total)}</dd></div>
              </dl>
              {order.status === 'Awaiting payment' && (
                <OrderPaymentPanel
                  autoPoll={order.id === createdOrderId}
                  cardCancelled={cardCancelled && order.id === createdOrderId}
                  disabled={!customer}
                  onStatusChange={onPaymentStatusChange}
                  order={order}
                  qrSize={192}
                />
              )}
              <Link className="panel-link account-order-link" to={`/account/orders/${order.id}`}>
                {t('viewDetails')} <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState icon={<PackageCheck size={22} />} title={t('noOrdersTitle')}>
          <p>{t('noOrdersDescription')}</p>
          <Link className="panel-button panel-button-primary" to="/">{t('startShopping')}</Link>
        </EmptyState>
      )}
    </>
  )
}
