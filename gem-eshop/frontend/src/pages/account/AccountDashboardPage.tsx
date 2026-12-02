import { ArrowRight, ClipboardList, CreditCard, Heart, LifeBuoy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supportApi, wishlistApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, StatCard } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAsync } from '../../hooks/useAsync'
import { useLanguage } from '../../i18n'
import type { StoreOrder } from '../../types/store'
import { timeAgo } from '../../utils/format'
import { formatPrice } from '../../utils/formatPrice'
import { orderStatusKey, ticketStatusKey } from './accountLabels'

export function AccountDashboardPage({ orders }: { orders: StoreOrder[] }) {
  const { customer } = useSession()
  const { language, t } = useLanguage()
  const locale = language === 'km' ? 'km-KH' : 'en-US'
  const extras = useAsync(
    () => Promise.all([wishlistApi.list(), supportApi.list()]).then(([wishlist, tickets]) => ({ wishlist, tickets })),
    customer?.id ?? '',
  )
  const awaiting = orders.filter((order) => order.status === 'Awaiting payment')
  const paidTotal = orders.filter((order) => order.status === 'Paid').reduce((sum, order) => sum + order.total, 0)
  const openTickets = extras.data?.tickets.filter((ticket) => ticket.status !== 'Closed') ?? []

  return (
    <>
      <PanelHeader description={t('accountOverviewDescription')} title={t('helloName', { name: customer?.name.split(' ')[0] ?? '' })} />

      {awaiting.length > 0 && (
        <Link className="account-callout" to={`/account/orders/${awaiting[0].id}`}>
          <CreditCard size={20} aria-hidden="true" />
          <span>{t('awaitingPaymentCallout', { count: awaiting.length })}</span>
          <b>{t('payNow')} <ArrowRight size={14} aria-hidden="true" /></b>
        </Link>
      )}

      <section className="panel-stats">
        <StatCard label={t('ordersTotalCount')} value={orders.length} />
        <StatCard label={t('ordersPaidTotal')} value={formatPrice(paidTotal)} />
        <StatCard label={t('wishlistTitle')} value={extras.data?.wishlist.length ?? '—'} />
        <StatCard label={t('openTicketsCount')} value={extras.data ? openTickets.length : '—'} />
      </section>

      <div className="panel-grid-2">
        <section className="panel-card">
          <div className="panel-card-head">
            <h2>{t('recentOrders')}</h2>
            <Link className="panel-link" to="/account/orders">{t('viewAll')} <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          {orders.length ? (
            <ul className="account-mini-list">
              {orders.slice(0, 5).map((order) => (
                <li key={order.id}>
                  <Link to={`/account/orders/${order.id}`}>
                    <span><b>#{order.id}</b><small>{timeAgo(order.createdAt, locale)} · {t('orderItems')}: {order.itemCount}</small></span>
                    <span className="account-mini-right">
                      <b>{formatPrice(order.total)}</b>
                      <StatusBadge label={t(orderStatusKey[order.status])} status={order.status} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<ClipboardList size={20} />} title={t('noOrdersTitle')}>
              <Link className="panel-button panel-button-primary" to="/">{t('startShopping')}</Link>
            </EmptyState>
          )}
        </section>

        <section className="panel-card">
          <div className="panel-card-head">
            <h2>{t('supportTitle')}</h2>
            <Link className="panel-link" to="/account/support">{t('viewAll')} <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          {extras.data?.tickets.length ? (
            <ul className="account-mini-list">
              {extras.data.tickets.slice(0, 5).map((ticket) => (
                <li key={ticket.id}>
                  <Link to={`/account/support/${ticket.id}`}>
                    <span><b>{ticket.subject}</b><small>{timeAgo(ticket.lastReplyAt ?? ticket.createdAt, locale)}</small></span>
                    <StatusBadge label={t(ticketStatusKey[ticket.status])} status={ticket.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<LifeBuoy size={20} />} title={t('noTickets')}>
              <p>{t('noTicketsDescription')}</p>
              <Link className="panel-button" to="/account/support">{t('newTicket')}</Link>
            </EmptyState>
          )}
          <Link className="account-shortcut" to="/account/wishlist">
            <Heart size={16} aria-hidden="true" /> {t('wishlistTitle')} <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </>
  )
}
