import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChevronRight, ExternalLink, PackageCheck, Plus, Search, Wallet, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { ReceiptButton } from '../../components/features/OrderReceipt'
import { MethodBadge } from '../../components/panel/MethodBadge'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState, StatCard } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { Modal } from '../../components/ui/Modal'
import { useSession } from '../../app/sessionContext'
import { useWallet } from '../../hooks/useWallet'
import type { StoreOrder } from '../../types/store'
import { useLanguage } from '../../i18n'
import { formatPrice } from '../../utils/formatPrice'
import { formatDateTime } from '../../utils/format'
import { methodKey, orderStatusKey } from './accountLabels'
import { useCustomerOrder } from '../../hooks/useCustomerOrder'
import { OrderDetailView } from './OrderDetailView'

type AccountOrdersPageProps = {
  orders: StoreOrder[]
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
  onOrderChange: (order: StoreOrder) => void
}

type StatusFilter = 'all' | StoreOrder['status']

const PAGE_SIZE = 15
const STATUS_FILTERS: StatusFilter[] = ['all', 'Awaiting payment', 'Paid', 'Failed']

/** Sum in whole cents, so many orders never drift by floating-point error. */
function sumTotals(orders: StoreOrder[]) {
  return orders.reduce((cents, order) => cents + Math.round(order.total * 100), 0) / 100
}

/** The order modal's content; mounted only while open so the detail loads on demand. */
function OrderModalContent({ orderId, orders, onClose, autoPoll, cardCancelled, onOrderChange, onPaymentStatusChange }: AccountOrdersPageProps & {
  orderId: string
  onClose: () => void
  autoPoll: boolean
  cardCancelled: boolean
}) {
  const { t } = useLanguage()
  const detail = useCustomerOrder(orderId, orders)
  const { data, order } = detail
  return (
    <Modal
      actions={
        <>
          {data && order && <ReceiptButton className="panel-button panel-button-small" lines={data.items} order={order} />}
          <Link aria-label={t('orderModalFullPage')} className="panel-icon-button" title={t('orderModalFullPage')} to={`/account/orders/${orderId}`}>
            <ExternalLink size={16} />
          </Link>
        </>
      }
      label={t('orderTitle', { id: orderId })}
      onClose={onClose}
      open
      title={
        <span className="modal-order-title">
          {t('orderTitle', { id: orderId })}
          {order && <StatusBadge label={t(orderStatusKey[order.status])} status={order.status} />}
        </span>
      }
    >
      <PanelState error={detail.error} hasData={Boolean(data)} loading={detail.loading} onRetry={detail.reload}>
        <OrderDetailView
          autoPoll={autoPoll}
          cardCancelled={cardCancelled}
          compact
          detail={detail}
          onOrderChange={onOrderChange}
          onPaymentStatusChange={onPaymentStatusChange}
        />
      </PanelState>
    </Modal>
  )
}

export function AccountOrdersPage({ orders, onPaymentStatusChange, onOrderChange }: AccountOrdersPageProps) {
  const { language, t } = useLanguage()
  const { customer } = useSession()
  const wallet = useWallet()
  const [searchParams, setSearchParams] = useSearchParams()
  const createdOrderId = searchParams.get('created')
  const cardCancelled = searchParams.get('payment') === 'card' && searchParams.get('cancelled') === '1'
  const createdOrder = orders.find((order) => order.id === createdOrderId)
  const openOrderId = searchParams.get('order')
  const locale = language === 'km' ? 'km-KH' : 'en-US'

  const statusParam = searchParams.get('status')
  const status: StatusFilter = STATUS_FILTERS.includes(statusParam as StatusFilter) ? statusParam as StatusFilter : 'all'
  const [query, setQuery] = useState('')
  const [visible, setVisible] = useState(PAGE_SIZE)

  function updateParams(change: (params: URLSearchParams) => void, replace = true) {
    setSearchParams((params) => {
      change(params)
      return params
    }, { replace })
  }

  // A just-placed order (or a return from Stripe) opens straight into its payment modal, once.
  const autoOpened = useRef(false)
  useEffect(() => {
    if (autoOpened.current || !createdOrderId || openOrderId) return
    autoOpened.current = true
    updateParams((params) => params.set('order', createdOrderId))
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [createdOrderId, openOrderId])

  const awaiting = orders.filter((order) => order.status === 'Awaiting payment')
  const awaitingPurchases = awaiting.filter((order) => order.orderType !== 'wallet_topup')
  const awaitingTotal = sumTotals(awaitingPurchases)
  const cheapestAwaiting = Math.min(...awaitingPurchases.map((order) => order.total))
  const paidOrderTotal = sumTotals(orders.filter((order) => order.status === 'Paid' && order.orderType !== 'wallet_topup'))

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = { all: orders.length, 'Awaiting payment': 0, Paid: 0, Failed: 0 }
    for (const order of orders) result[order.status] += 1
    return result
  }, [orders])

  const filtered = useMemo(() => {
    const needle = query.replace(/^#/, '').trim().toLowerCase()
    return orders.filter((order) =>
      (status === 'all' || order.status === status)
      && (!needle || order.id.includes(needle) || order.promotionCode?.toLowerCase().includes(needle)))
  }, [orders, query, status])
  const shown = filtered.slice(0, visible)

  function chooseStatus(next: StatusFilter) {
    setVisible(PAGE_SIZE)
    updateParams((params) => {
      if (next === 'all') params.delete('status')
      else params.set('status', next)
    })
  }

  const openOrder = (id: string) => updateParams((params) => params.set('order', id), false)
  const closeOrder = () => updateParams((params) => {
    params.delete('order')
    params.delete('payment')
    params.delete('cancelled')
  })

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
        <section className="panel-stats" aria-label={t('orderSummary')}>
          <StatCard label={t('ordersTotalCount')} value={orders.length} />
          <StatCard
            hint={awaitingPurchases.length ? formatPrice(awaitingTotal) : undefined}
            label={t('ordersAwaitingCount')}
            tone={awaiting.length ? 'alert' : undefined}
            value={awaiting.length}
          />
          <StatCard label={t('ordersPaidTotal')} value={formatPrice(paidOrderTotal)} />
          <StatCard
            hint={<Link className="panel-link" to="/account#wallet-topup"><Plus size={12} aria-hidden="true" /> {t('addCredit')}</Link>}
            label={t('walletBalance')}
            value={typeof wallet.balance === 'number' ? formatPrice(wallet.balance) : '—'}
          />
        </section>
      )}
      {wallet.enabled && awaitingPurchases.length > 0 && typeof wallet.balance === 'number' && (
        <div className={`account-wallet-banner${wallet.balance >= cheapestAwaiting ? ' is-ready' : ''}`} role="status">
          <Wallet size={20} aria-hidden="true" />
          <span>
            <b>{t('ordersUnpaidBanner', { count: awaitingPurchases.length, amount: formatPrice(awaitingTotal) })}</b>
            <small>
              {wallet.balance >= awaitingTotal
                ? t('ordersWalletCoversAll', { balance: formatPrice(wallet.balance) })
                : wallet.balance >= cheapestAwaiting
                  ? t('ordersWalletCoversSome', { balance: formatPrice(wallet.balance) })
                  : t('ordersWalletTooLow', { balance: formatPrice(wallet.balance) })}
            </small>
          </span>
          {status !== 'Awaiting payment' && (
            <button className="panel-button panel-button-small" onClick={() => chooseStatus('Awaiting payment')} type="button">
              {t('ordersShowUnpaid')}
            </button>
          )}
        </div>
      )}

      {orders.length === 0 ? (
        <EmptyState icon={<PackageCheck size={22} />} title={t('noOrdersTitle')}>
          <p>{t('noOrdersDescription')}</p>
          <Link className="panel-button panel-button-primary" to="/">{t('startShopping')}</Link>
        </EmptyState>
      ) : (
        <section className="panel-card account-orders-card">
          <div className="panel-toolbar account-orders-toolbar">
            <div className="panel-segmented" role="group" aria-label={t('orderStatus')}>
              {STATUS_FILTERS.map((item) => (
                <button aria-pressed={status === item} key={item} onClick={() => chooseStatus(item)} type="button">
                  {item === 'all' ? t('all') : t(orderStatusKey[item])}
                  <span className="account-orders-count">{counts[item]}</span>
                </button>
              ))}
            </div>
            <label className="panel-search">
              <Search size={15} aria-hidden="true" />
              <input
                aria-label={t('ordersSearchPlaceholder')}
                onChange={(event) => { setQuery(event.target.value); setVisible(PAGE_SIZE) }}
                placeholder={t('ordersSearchPlaceholder')}
                type="search"
                value={query}
              />
              {query && (
                <button aria-label={t('clearSearch')} className="panel-search-clear" onClick={() => setQuery('')} type="button"><X size={14} /></button>
              )}
            </label>
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon={<Search size={22} />} title={t('ordersNoMatches')}>
              <button className="panel-button" onClick={() => { setQuery(''); chooseStatus('all') }} type="button">{t('clearFilters')}</button>
            </EmptyState>
          ) : (
            <div className="panel-table-wrap">
              <table className="panel-table account-orders-table">
                <thead>
                  <tr>
                    <th scope="col">{t('ordersColOrder')}</th>
                    <th scope="col">{t('orderDate')}</th>
                    <th scope="col">{t('paymentMethod')}</th>
                    <th scope="col">{t('orderStatus')}</th>
                    <th className="num" scope="col">{t('orderTotal')}</th>
                    <th scope="col"><span className="sr-only">{t('ordersColActions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((order) => {
                    const unpaid = order.status === 'Awaiting payment'
                    return (
                      <tr
                        className={`account-orders-row${unpaid ? ' is-unpaid' : ''}${openOrderId === order.id ? ' is-selected' : ''}`}
                        key={order.id}
                        onClick={() => openOrder(order.id)}
                      >
                        <td data-label={t('ordersColOrder')}>
                          <button
                            aria-label={t('ordersOpenOrder', { id: order.id })}
                            className="account-orders-id"
                            onClick={(event) => { event.stopPropagation(); openOrder(order.id) }}
                            type="button"
                          >
                            #{order.id}
                          </button>
                          <small>
                            {order.orderType === 'wallet_topup'
                              ? t('walletTopupPayment')
                              : `${order.itemCount} × ${t('orderItems').toLowerCase()}`}
                            {order.promotionCode && <> · <code>{order.promotionCode}</code></>}
                          </small>
                        </td>
                        <td data-label={t('orderDate')}>{formatDateTime(order.createdAt, locale)}</td>
                        <td data-label={t('paymentMethod')}>
                          {order.paymentMethod ? <MethodBadge label={t(methodKey[order.paymentMethod])} method={order.paymentMethod} /> : '—'}
                        </td>
                        <td data-label={t('orderStatus')}>
                          <StatusBadge label={t(orderStatusKey[order.status])} status={order.status} />
                        </td>
                        <td className="num" data-label={t('orderTotal')}>
                          <b>{formatPrice(order.total)}</b>
                          {order.discount ? <small className="account-order-saved">{t('ordersSaved', { amount: formatPrice(order.discount) })}</small> : null}
                        </td>
                        <td className="account-orders-action">
                          {unpaid ? (
                            <button
                              className="panel-button panel-button-primary panel-button-small"
                              onClick={(event) => { event.stopPropagation(); openOrder(order.id) }}
                              type="button"
                            >
                              {t('payNow')}
                            </button>
                          ) : (
                            <span className="account-orders-chevron" aria-hidden="true"><ChevronRight size={16} /></span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {filtered.length > shown.length && (
            <div className="account-orders-foot">
              <button className="panel-button" onClick={() => setVisible((count) => count + PAGE_SIZE)} type="button">
                {t('ordersShowMore', { shown: shown.length, total: filtered.length })}
              </button>
            </div>
          )}
        </section>
      )}

      {openOrderId && (
        <OrderModalContent
          autoPoll={openOrderId === createdOrderId}
          cardCancelled={cardCancelled && openOrderId === createdOrderId}
          key={openOrderId}
          onClose={closeOrder}
          onOrderChange={onOrderChange}
          onPaymentStatusChange={onPaymentStatusChange}
          orderId={openOrderId}
          orders={orders}
        />
      )}
    </>
  )
}
