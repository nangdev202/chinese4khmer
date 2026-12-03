import { useParams } from 'react-router-dom'
import { ReceiptButton } from '../../components/features/OrderReceipt'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { PanelState } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useLanguage } from '../../i18n'
import type { StoreOrder } from '../../types/store'
import { formatDateTime } from '../../utils/format'
import { orderStatusKey } from './accountLabels'
import { useCustomerOrder } from '../../hooks/useCustomerOrder'
import { OrderDetailView } from './OrderDetailView'

/** /account/orders/:orderId: full-page order detail (the list opens the same view in a modal). */
export function AccountOrderDetailPage({ onOrderChange, onPaymentStatusChange, orders }: {
  orders: StoreOrder[]
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
  onOrderChange: (order: StoreOrder) => void
}) {
  const { orderId = '' } = useParams()
  const { language, t } = useLanguage()
  const locale = language === 'km' ? 'km-KH' : 'en-US'
  const detail = useCustomerOrder(orderId, orders)
  const { data, order } = detail

  return (
    <>
      <PanelHeader
        actions={data && order ? <ReceiptButton lines={data.items} order={order} /> : undefined}
        back={{ to: '/account/orders', label: t('navOrders') }}
        description={order && t('orderPlacedOn', { date: formatDateTime(order.createdAt, locale) })}
        title={<>{t('orderTitle', { id: orderId })} {order && <StatusBadge label={t(orderStatusKey[order.status])} status={order.status} />}</>}
      />
      <PanelState error={detail.error} hasData={Boolean(data)} loading={detail.loading} onRetry={detail.reload}>
        <OrderDetailView detail={detail} onOrderChange={onOrderChange} onPaymentStatusChange={onPaymentStatusChange} />
      </PanelState>
    </>
  )
}
