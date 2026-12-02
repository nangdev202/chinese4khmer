import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, ChevronRight, ClipboardList, CreditCard, Heart, LifeBuoy, Package, Plus, ShoppingBag, UserRound, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supportApi, walletApi, wishlistApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { OrderPaymentPanel } from '../../components/features/OrderPaymentPanel'
import { EmptyState } from '../../components/panel/PanelState'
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

  const firstName = customer?.name.split(' ')[0] ?? ''
  const stats = [
    { to: '/account/orders', label: t('ordersTotalCount'), value: orders.length, icon: ClipboardList, tone: 'lime' },
    { to: '/account/orders', label: t('ordersPaidTotal'), value: formatPrice(paidTotal), icon: CreditCard, tone: 'green' },
    { to: '/account/wishlist', label: t('wishlistTitle'), value: extras.data?.wishlist.length ?? '—', icon: Heart, tone: 'rose' },
    { to: '/account/support', label: t('openTicketsCount'), value: extras.data ? openTickets.length : '—', icon: LifeBuoy, tone: 'blue' },
  ] as const

  return (
    <div className="account-overview">
      <section className="account-hero">
        <div className="account-hero-main">
          <span className="account-hero-avatar" aria-hidden="true">{firstName.slice(0, 1).toUpperCase() || '?'}</span>
          <div>
            <span className="account-hero-eyebrow">{t('myAccount')}</span>
            <h1>{t('helloName', { name: firstName })}</h1>
            <p>{t('accountOverviewDescription')}</p>
            <div className="account-hero-actions">
              <Link className="account-hero-button is-primary" to="/"><ShoppingBag size={15} aria-hidden="true" /> {t('continueShopping')}</Link>
              <Link className="account-hero-button" to="/account/support"><LifeBuoy size={15} aria-hidden="true" /> {t('getHelp')}</Link>
            </div>
          </div>
        </div>
        <div className="account-hero-wallet">
          <span><Wallet size={15} aria-hidden="true" /> {t('walletBalance')}</span>
          <strong>{walletData ? formatPrice(walletData.balance) : '—'}</strong>
          <small>{t('walletHeroHint')}</small>
          <a className="account-hero-button is-light" href="#wallet-topup"><Plus size={15} aria-hidden="true" /> {t('addCredit')}</a>
        </div>
      </section>

      {awaiting.length > 0 && (
        <Link className="account-callout" to={`/account/orders/${awaiting[0].id}`}>
          <CreditCard size={20} aria-hidden="true" />
          <span>{t('awaitingPaymentCallout', { count: awaiting.length })}</span>
          <b>{t('payNow')} <ArrowRight size={14} aria-hidden="true" /></b>
        </Link>
      )}

      <section className="account-stats">
        {stats.map(({ to, label, value, icon: Icon, tone }) => (
          <Link className="account-stat" key={label} to={to}>
            <span className={`account-stat-icon tone-${tone}`}><Icon size={18} aria-hidden="true" /></span>
            <span className="account-stat-copy">
              <small>{label}</small>
              <strong>{value}</strong>
            </span>
            <ArrowRight className="account-stat-arrow" size={15} aria-hidden="true" />
          </Link>
        ))}
      </section>

      <div className="account-overview-grid">
        <div className="account-overview-main">
          <section className="panel-card account-section">
            <div className="panel-card-head">
              <h2><ClipboardList size={17} aria-hidden="true" /> {t('recentOrders')}</h2>
              <Link className="panel-link" to="/account/orders">{t('viewAll')} <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>
            {orders.length ? (
              <ul className="account-recent-list">
                {orders.slice(0, 5).map((order) => (
                  <li key={order.id}>
                    <Link to={`/account/orders/${order.id}`}>
                      <span className={`account-recent-icon${order.orderType === 'wallet_topup' ? ' is-topup' : ''}`} aria-hidden="true">
                        {order.orderType === 'wallet_topup' ? <Wallet size={16} /> : <Package size={16} />}
                      </span>
                      <span className="account-recent-copy">
                        <b>#{order.id}</b>
                        <small>
                          {timeAgo(order.createdAt, locale)} · {order.orderType === 'wallet_topup' ? t('walletTopupPayment') : `${t('orderItems')}: ${order.itemCount}`}
                        </small>
                      </span>
                      <StatusBadge label={t(orderStatusKey[order.status])} status={order.status} />
                      <b className="account-recent-total">{formatPrice(order.total)}</b>
                      <ChevronRight className="account-recent-chevron" size={16} aria-hidden="true" />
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

          <section className="panel-card account-section wallet-account-card" id="wallet-topup">
            <div className="panel-card-head">
              <div>
                <h2><Wallet size={17} aria-hidden="true" /> {t('walletTopupTitle')}</h2>
                <p>{t('walletTopupDescription')}</p>
              </div>
            </div>
            {walletError && <p className="form-error" role="alert">{walletError}</p>}
            <div className="wallet-layout">
              <form className="wallet-topup-form" onSubmit={(event) => void submitTopup(event)}>
                <div className="wallet-amount-presets" role="group" aria-label={t('walletTopupAmount')}>
                  {['5', '10', '25', '50'].map((preset) => (
                    <button aria-pressed={amount === preset} key={preset} onClick={() => setAmount(preset)} type="button">${preset}</button>
                  ))}
                </div>
                <label className="form-field">
                  <span>{t('walletTopupAmount')}</span>
                  <span className="wallet-amount-input">
                    <i aria-hidden="true">$</i>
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
                  </span>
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
                  <Plus size={15} aria-hidden="true" /> {topupAction.pending ? t('placingOrder') : t('walletTopupAction')}
                </button>
                {topupAction.error && <p className="form-error" role="alert">{topupAction.error}</p>}
              </form>
              <div className="wallet-ledger">
                <h3>{t('walletLedgerTitle')}</h3>
                {walletData?.entries.length ? (
                  <ul className="account-mini-list">
                    {walletData.entries.slice(0, 6).map((entry) => (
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
                ) : walletData ? (
                  <p className="wallet-empty"><Wallet size={18} aria-hidden="true" /> {t('walletNoActivity')}</p>
                ) : null}
              </div>
            </div>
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
          </section>
        </div>

        <aside className="account-overview-side">
          <section className="panel-card account-section">
            <div className="panel-card-head">
              <h2><LifeBuoy size={17} aria-hidden="true" /> {t('supportTitle')}</h2>
              <Link className="panel-link" to="/account/support">{t('viewAll')} <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>
            {extras.data?.tickets.length ? (
              <ul className="account-mini-list">
                {extras.data.tickets.slice(0, 4).map((ticket) => (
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
          </section>

          <section className="panel-card account-section">
            <h2>{t('quickLinks')}</h2>
            <nav className="account-quick-links">
              <Link to="/account/wishlist"><span className="account-stat-icon tone-rose"><Heart size={16} aria-hidden="true" /></span>{t('wishlistTitle')}<ChevronRight size={16} aria-hidden="true" /></Link>
              <Link to="/account/profile"><span className="account-stat-icon tone-green"><UserRound size={16} aria-hidden="true" /></span>{t('navProfile')}<ChevronRight size={16} aria-hidden="true" /></Link>
              <Link to="/account/support"><span className="account-stat-icon tone-blue"><LifeBuoy size={16} aria-hidden="true" /></span>{t('newTicket')}<ChevronRight size={16} aria-hidden="true" /></Link>
              <Link to="/"><span className="account-stat-icon tone-lime"><ShoppingBag size={16} aria-hidden="true" /></span>{t('backToStore')}<ChevronRight size={16} aria-hidden="true" /></Link>
            </nav>
          </section>
        </aside>
      </div>
    </div>
  )
}
