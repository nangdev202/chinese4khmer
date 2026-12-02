import { useState } from 'react'
import { Check, Copy, LifeBuoy } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ordersApi } from '../../api'
import { OrderPaymentPanel } from '../../components/features/OrderPaymentPanel'
import { ReceiptButton } from '../../components/features/OrderReceipt'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { PanelState } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { Timeline } from '../../components/panel/Timeline'
import { useAsync } from '../../hooks/useAsync'
import { useLanguage } from '../../i18n'
import type { StoreOrder } from '../../types/store'
import { formatDateTime } from '../../utils/format'
import { formatPrice } from '../../utils/formatPrice'
import { describeCustomerEvent, orderStatusKey } from './accountLabels'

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

export function AccountOrderDetailPage({ onPaymentStatusChange, orders }: {
  orders: StoreOrder[]
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
}) {
  const { orderId = '' } = useParams()
  const { language, t } = useLanguage()
  const locale = language === 'km' ? 'km-KH' : 'en-US'
  const { data, loading, error, reload } = useAsync(() => ordersApi.detail(orderId), orderId)
  // The list copy carries client-side payment state (e.g. a fresh Telegram link).
  const order = orders.find((item) => item.id === orderId) ?? data?.order

  return (
    <>
      <PanelHeader
        actions={data && order ? <ReceiptButton lines={data.items} order={order} /> : undefined}
        back={{ to: '/account/orders', label: t('navOrders') }}
        description={order && t('orderPlacedOn', { date: formatDateTime(order.createdAt, locale) })}
        title={<>{t('orderTitle', { id: orderId })} {order && <StatusBadge label={t(orderStatusKey[order.status])} status={order.status} />}</>}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && order && (
          <div className="panel-detail">
            <div className="panel-detail-main">
              {order.status === 'Awaiting payment' && (
                <section className="panel-card">
                  <OrderPaymentPanel
                    onStatusChange={(id, status) => { onPaymentStatusChange(id, status); reload() }}
                    order={order}
                    qrSize={192}
                  />
                </section>
              )}
              <section className="panel-card">
                <h2>{t('yourItems')}</h2>
                <ul className="delivery-list">
                  {data.items.map((item) => (
                    <li className="delivery-row" key={item.id}>
                      <div className="delivery-row-head">
                        <div>
                          <b>{item.productName}</b>
                          <small>
                            {formatPrice(item.unitPrice)}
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
                {order.discount ? (
                  <div className="panel-total panel-total-discount">
                    <span>{t('discountLine')}{order.promotionCode ? ` · ${order.promotionCode}` : ''}</span>
                    <b>−{formatPrice(order.discount)}</b>
                  </div>
                ) : null}
                <div className="panel-total"><span>{t('orderTotal')}</span><b>{formatPrice(order.total)}</b></div>
              </section>
            </div>
            <aside className="panel-detail-side">
              <section className="panel-card">
                <h2>{t('orderTimeline')}</h2>
                <Timeline describe={(event) => describeCustomerEvent(event, t)} events={data.events} locale={locale} />
              </section>
              <section className="panel-card panel-help-card">
                <LifeBuoy size={20} aria-hidden="true" />
                <h2>{t('needHelpWithOrder')}</h2>
                <p>{t('needHelpDescription')}</p>
                <Link className="panel-button" to={`/account/support?order=${encodeURIComponent(order.id)}`}>{t('contactAboutOrder')}</Link>
              </section>
            </aside>
          </div>
        )}
      </PanelState>
    </>
  )
}
