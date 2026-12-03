import { useState } from 'react'
import { CalendarClock, Check, CircleDollarSign, Copy, LifeBuoy, Package, Receipt, RotateCcw, XCircle } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { catalogApi, ordersApi } from '../../api'
import { useCartContext } from '../../app/cartContext'
import { OrderPaymentPanel } from '../../components/features/OrderPaymentPanel'
import { MethodBadge } from '../../components/panel/MethodBadge'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { Timeline } from '../../components/panel/Timeline'
import type { CustomerOrderDetail } from '../../hooks/useCustomerOrder'
import { useWallet } from '../../hooks/useWallet'
import { useLanguage } from '../../i18n'
import type { Product, StoreOrder } from '../../types/store'
import { formatDateTime } from '../../utils/format'
import { formatPrice } from '../../utils/formatPrice'
import { describeCustomerEvent, methodKey } from './accountLabels'

function CopyButton({ text }: { text: string }) {
  const { t } = useLanguage()
  const [copied, setCopied] = useState(false)
  return (
    <button
      className="panel-button panel-button-small"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1800)
        })
      }}
      type="button"
    >
      {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />} {copied ? t('copied') : t('copy')}
    </button>
  )
}

type OrderDetailViewProps = {
  detail: CustomerOrderDetail
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
  onOrderChange: (order: StoreOrder) => void
  autoPoll?: boolean
  cardCancelled?: boolean
  /** Modal: one column, help card shortened. */
  compact?: boolean
}

/** Everything about one order for its customer: pay, items and deliveries, timeline, help. */
export function OrderDetailView({ detail, onPaymentStatusChange, onOrderChange, autoPoll, cardCancelled, compact }: OrderDetailViewProps) {
  const { language, t } = useLanguage()
  const locale = language === 'km' ? 'km-KH' : 'en-US'
  const wallet = useWallet()
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string>()
  const cart = useCartContext()
  const navigate = useNavigate()
  const [reordering, setReordering] = useState(false)
  const [reorderNote, setReorderNote] = useState<string>()
  const { data, order, reload } = detail
  if (!data || !order) return null

  const awaiting = order.status === 'Awaiting payment'
  const isTopup = order.orderType === 'wallet_topup'

  async function cancelOrder() {
    if (!order || !window.confirm(t('cancelOrderConfirm', { id: order.id }))) return
    setCancelling(true)
    setCancelError(undefined)
    try {
      onOrderChange(await ordersApi.cancel(order.id))
      reload()
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : t('paymentUnavailable'))
    } finally {
      setCancelling(false)
    }
  }

  /**
   * Puts this order's items back in the cart at today's prices (the same package and game ID),
   * then opens checkout. Items no longer for sale are skipped and reported.
   */
  async function buyAgain() {
    if (!data) return
    setReordering(true)
    setReorderNote(undefined)
    const products = new Map<string, Product | null>()
    let added = 0
    let skipped = 0
    for (const line of data.items) {
      if (!products.has(line.productId)) {
        products.set(line.productId, await catalogApi.getProduct(line.productId).catch(() => null))
      }
      const product = products.get(line.productId)
      const option = product?.options?.find((item) => `${product.name} - ${item.name}` === line.productName)
      if (!product || product.sourceUrl || product.availability === 'out_of_stock' || (product.options?.length && !option)) {
        skipped += 1
        continue
      }
      cart.add(option ? { ...product, price: option.price } : product, line.playerId, option?.id)
      added += 1
    }
    setReordering(false)
    if (added && !skipped) navigate('/checkout')
    else setReorderNote(added ? t('buyAgainPartial', { added, skipped }) : t('buyAgainNone'))
  }

  return (
    <div className={`order-view${compact ? ' order-view-compact' : ''}`}>
      <dl className="order-view-facts">
        <div>
          <dt><CalendarClock size={14} aria-hidden="true" /> {t('orderDate')}</dt>
          <dd>{formatDateTime(order.createdAt, locale)}</dd>
        </div>
        <div>
          <dt><Receipt size={14} aria-hidden="true" /> {t('paymentMethod')}</dt>
          <dd>{order.paymentMethod ? <MethodBadge label={t(methodKey[order.paymentMethod])} method={order.paymentMethod} /> : '—'}</dd>
        </div>
        <div>
          <dt><Package size={14} aria-hidden="true" /> {t('orderItems')}</dt>
          <dd>{isTopup ? t('walletTopupPayment') : order.itemCount}</dd>
        </div>
        <div>
          <dt><CircleDollarSign size={14} aria-hidden="true" /> {order.paidAt ? t('paidAtLabel') : t('orderTotal')}</dt>
          <dd>{order.paidAt ? formatDateTime(order.paidAt, locale) : formatPrice(order.total)}</dd>
        </div>
      </dl>

      {!awaiting && !isTopup && data.items.length > 0 && (
        <div className="order-view-reorder">
          <span>
            <b>{t('buyAgainTitle')}</b>
            <small>{reorderNote ?? t('buyAgainHint')}</small>
          </span>
          {reorderNote && cart.items.length > 0 ? (
            <Link className="panel-button panel-button-primary" to="/checkout">{t('goToCheckout', { count: cart.items.length })}</Link>
          ) : (
            <button className="panel-button panel-button-primary" disabled={reordering} onClick={() => void buyAgain()} type="button">
              <RotateCcw size={14} aria-hidden="true" /> {reordering ? t('buyAgainWorking') : t('buyAgain')}
            </button>
          )}
        </div>
      )}

      {awaiting && (
        <section className="panel-card order-view-pay">
          <div className="order-view-pay-head">
            <div>
              <h3>{t('choosePaymentMethod')}</h3>
              <p className="panel-muted">{t('choosePaymentMethodHelp', { amount: formatPrice(order.total) })}</p>
            </div>
            <button className="panel-button panel-button-small order-view-cancel" disabled={cancelling} onClick={() => void cancelOrder()} type="button">
              <XCircle size={14} aria-hidden="true" /> {cancelling ? t('cancellingOrder') : t('cancelOrder')}
            </button>
          </div>
          {cancelError && <p className="form-error" role="alert">{cancelError}</p>}
          <OrderPaymentPanel
            autoPoll={autoPoll}
            cardCancelled={cardCancelled}
            onStatusChange={(id, status) => { onPaymentStatusChange(id, status); reload() }}
            order={order}
            qrSize={compact ? 176 : 192}
            wallet={{ ...wallet, onPaid: (paid) => { onOrderChange(paid); wallet.reload(); reload() } }}
          />
        </section>
      )}

      <div className="order-view-grid">
        <section className="panel-card order-view-items">
          <h3>{isTopup ? t('walletTopupPayment') : t('yourItems')}</h3>
          {data.items.length > 0 && (
            <ul className="delivery-list">
              {data.items.map((item) => (
                <li className="delivery-row" key={item.id}>
                  <div className="delivery-row-head">
                    <div>
                      <b>{item.productName}</b>
                      <small>
                        {item.listPrice && item.listPrice > item.unitPrice && <s>{formatPrice(item.listPrice)}</s>} {formatPrice(item.unitPrice)}
                        {item.playerId && <> · {t('playerIdLabel')} <code>{item.playerId}</code></>}
                      </small>
                    </div>
                    <StatusBadge
                      label={item.delivery.status === 'Delivered' ? t('deliveryDelivered') : t('deliveryPending')}
                      status={item.delivery.status === 'Delivered' ? 'Delivered' : order.status === 'Paid' ? 'Pending' : 'Closed'}
                    />
                  </div>
                  {item.delivery.status === 'Delivered' ? (
                    <div className="delivery-data">
                      {item.delivery.data ? (
                        <>
                          <pre>{item.delivery.data}</pre>
                          <CopyButton text={item.delivery.data} />
                        </>
                      ) : <span>{t('deliveredNoDetails')}</span>}
                      <small>{t('deliveredOn', { date: formatDateTime(item.delivery.deliveredAt, locale) })}</small>
                    </div>
                  ) : (
                    <p className="panel-muted">{order.status === 'Paid' ? t('deliveryPreparing') : t('deliveryAwaitingPayment')}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="order-view-totals">
            {order.discount ? (
              <>
                <div><span>{t('subtotal')}</span><b>{formatPrice(order.subtotal ?? order.total + order.discount)}</b></div>
                <div className="is-discount">
                  <span>{t('discountLine')}{order.promotionCode ? ` · ${order.promotionCode}` : ''}</span>
                  <b>−{formatPrice(order.discount)}</b>
                </div>
              </>
            ) : null}
            <div className="is-total"><span>{t('orderTotal')}</span><b>{formatPrice(order.total)}</b></div>
          </div>
        </section>

        <aside className="order-view-side">
          <section className="panel-card">
            <h3>{t('orderTimeline')}</h3>
            <Timeline describe={(event) => describeCustomerEvent(event, t)} events={data.events} locale={locale} />
          </section>
          <section className="panel-card panel-help-card">
            <LifeBuoy size={20} aria-hidden="true" />
            <h3>{t('needHelpWithOrder')}</h3>
            {!compact && <p>{t('needHelpDescription')}</p>}
            <Link className="panel-button" to={`/account/support?order=${encodeURIComponent(order.id)}`}>{t('contactAboutOrder')}</Link>
          </section>
        </aside>
      </div>
    </div>
  )
}
