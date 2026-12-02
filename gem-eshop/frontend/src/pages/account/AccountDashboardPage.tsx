import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, ClipboardList, CreditCard, Heart, LifeBuoy, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supportApi, walletApi, wishlistApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { OrderPaymentPanel } from '../../components/features/OrderPaymentPanel'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, StatCard } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useLanguage } from '../../i18n'
import type { PaymentMethod, StoreOrder } from '../../types/store'
import { formatDateTime, timeAgo } from '../../utils/format'
import { formatPrice } from '../../utils/formatPrice'
import { orderStatusKey, ticketStatusKey } from './accountLabels'
import { usePaymentsConfig } from '../../hooks/usePaymentsConfig'

export function AccountDashboardPage({
  orders,
  onCreateTopup,
  onPaymentStatusChange,
}: {
  orders: StoreOrder[]
  onCreateTopup: (amount: number, method: PaymentMethod) => Promise<StoreOrder>
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
}) {
  const { customer } = useSession()
  const { language, t } = useLanguage()
  const locale = language === 'km' ? 'km-KH' : 'en-US'
  const [amount, setAmount] = useState('10')
  const [method, setMethod] = useState<PaymentMethod>('khqr')
  const [topupOrder, setTopupOrder] = useState<StoreOrder | null>(null)
  const { data: walletData, error: walletError, loading: walletLoading, reload: reloadWallet } =
    useAsync(() => walletApi.account(), customer?.id ?? '')
  const topupAction = useAction()
  const paymentsConfig = usePaymentsConfig()
  const extras = useAsync(
    () => Promise.all([wishlistApi.list(), supportApi.list()]).then(([wishlist, tickets]) => ({ wishlist, tickets })),
    customer?.id ?? '',
  )
  const awaiting = orders.filter((order) => order.status === 'Awaiting payment')
  const paidTotal = orders
    .filter((order) => order.status === 'Paid' && order.orderType !== 'wallet_topup')
    .reduce((sum, order) => sum + order.total, 0)
  const openTickets = extras.data?.tickets.filter((ticket) => ticket.status !== 'Closed') ?? []
  const paymentEnabled = (candidate: PaymentMethod) => candidate === 'khqr'
    ? paymentsConfig?.methods.khqr.enabled ?? true
    : Boolean(paymentsConfig?.methods[candidate].enabled)

  useEffect(() => {
    if (orders.some((order) => order.orderType === 'wallet_topup' && order.status === 'Paid')) reloadWallet()
  }, [orders, reloadWallet])

  async function submitTopup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1 || parsedAmount > 500 || Math.round(parsedAmount * 100) !== parsedAmount * 100) {
      topupAction.setError(t('walletTopupBounds'))
      return
    }
    const order = await topupAction.run(() => onCreateTopup(parsedAmount, method))
    if (order) setTopupOrder(order)
  }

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
        <StatCard label={t('walletBalance')} value={walletData ? formatPrice(walletData.balance) : '—'} />
        <StatCard label={t('wishlistTitle')} value={extras.data?.wishlist.length ?? '—'} />
        <StatCard label={t('openTicketsCount')} value={extras.data ? openTickets.length : '—'} />
      </section>

      <section className="panel-card wallet-account-card">
        <div className="panel-card-head">
          <div>
            <h2><Wallet size={18} aria-hidden="true" /> {t('walletTopupTitle')}</h2>
            <p>{t('walletTopupDescription')}</p>
          </div>
        </div>
        {walletError && <p className="form-error" role="alert">{walletError}</p>}
        <p className="wallet-balance-value">{t('walletBalance')}: <b>{walletData ? formatPrice(walletData.balance) : '—'}</b></p>
        <form className="wallet-topup-form" onSubmit={(event) => void submitTopup(event)}>
          <label className="form-field">
            <span>{t('walletTopupAmount')}</span>
            <input
              className="plain-form-input"
              max="500"
              min="1"
              onChange={(event) => setAmount(event.target.value)}
              required
              step="0.01"
              type="number"
              value={amount}
            />
          </label>
          <label className="form-field">
            <span>{t('paymentMethod')}</span>
            <select className="plain-form-input" onChange={(event) => setMethod(event.target.value as PaymentMethod)} value={method}>
              {(['khqr', 'card', 'telegram'] as const).filter(paymentEnabled).map((paymentMethod) => (
                <option key={paymentMethod} value={paymentMethod}>{t(`${paymentMethod}Payment`)}</option>
              ))}
            </select>
          </label>
          <button className="panel-button panel-button-primary" disabled={topupAction.pending || walletLoading} type="submit">
            {topupAction.pending ? t('placingOrder') : t('walletTopupAction')}
          </button>
        </form>
        {topupAction.error && <p className="form-error" role="alert">{topupAction.error}</p>}
        {topupOrder && (
          <div className="wallet-topup-payment">
            <h3>{t('walletTopupPayment')} · {formatPrice(topupOrder.total)}</h3>
            <OrderPaymentPanel
              autoPoll
              onStatusChange={(orderId, status) => {
                onPaymentStatusChange(orderId, status)
                if (status === 'Paid') reloadWallet()
              }}
              order={topupOrder}
              qrSize={192}
            />
          </div>
        )}
        {walletData?.entries.length ? (
          <div className="wallet-ledger">
            <h3>{t('walletLedgerTitle')}</h3>
            <ul className="account-mini-list">
              {walletData.entries.slice(0, 8).map((entry) => (
                <li key={entry.id}>
                  <span>
                    <b>{t(entry.entryType === 'topup' ? 'walletRecentCredit' : entry.entryType === 'purchase' ? 'walletPurchase' : entry.entryType === 'refund' ? 'walletRefund' : 'walletAdjustment')}</b>
                    <small>{entry.description} · {formatDateTime(entry.createdAt, locale)}</small>
                  </span>
                  <strong className={entry.amount < 0 ? 'wallet-entry-negative' : 'wallet-entry-positive'}>
                    {entry.amount < 0 ? '−' : '+'}{formatPrice(Math.abs(entry.amount))}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
        ) : walletData ? <p className="panel-muted">{t('walletNoActivity')}</p> : null}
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
                    <span>
                      <b>#{order.id}</b>
                      <small>
                        {timeAgo(order.createdAt, locale)} · {order.orderType === 'wallet_topup' ? t('walletTopupPayment') : `${t('orderItems')}: ${order.itemCount}`}
                      </small>
                    </span>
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
