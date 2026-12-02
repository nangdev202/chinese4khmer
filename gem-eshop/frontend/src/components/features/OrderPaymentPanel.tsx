import { useState } from 'react'
import { CreditCard, QrCode, Send } from 'lucide-react'
import { usePaymentsConfig } from '../../hooks/usePaymentsConfig'
import { useLanguage } from '../../i18n'
import type { PaymentMethod, StoreOrder } from '../../types/store'
import { HostedPaymentPanel } from './HostedPaymentPanel'
import { KhqrPaymentPanel } from './KhqrPaymentPanel'

type OrderPaymentPanelProps = {
  order: StoreOrder
  disabled?: boolean
  autoPoll?: boolean
  qrSize?: number
  /** Customer returned from Stripe with "cancel". */
  cardCancelled?: boolean
  onStatusChange?: (orderId: string, status: StoreOrder['status']) => void
}

const methodIcons = { khqr: QrCode, card: CreditCard, telegram: Send }

/**
 * Pays one order with the method the customer chose at checkout, and lets them switch to another
 * enabled method while it is unpaid (e.g. from KHQR to card).
 */
export function OrderPaymentPanel({
  order,
  disabled,
  autoPoll,
  qrSize,
  cardCancelled,
  onStatusChange,
}: OrderPaymentPanelProps) {
  const { t } = useLanguage()
  const config = usePaymentsConfig()
  const [method, setMethod] = useState<PaymentMethod>(order.paymentMethod === 'wallet' || order.paymentMethod === 'cash' ? 'khqr' : order.paymentMethod ?? 'khqr')

  const enabled = (['khqr', 'card', 'telegram'] as const).filter((item) =>
    item === method || (config ? config.methods[item].enabled : item === 'khqr'))
  const labels: Record<PaymentMethod, string> = {
    khqr: t('khqrPayment'),
    card: t('cardPayment'),
    telegram: t('telegramPayment'),
  }

  return (
    <div className="order-payment">
      {order.status === 'Awaiting payment' && enabled.length > 1 && (
        <div className="order-payment-methods" role="tablist" aria-label={t('paymentMethod')}>
          {enabled.map((item) => {
            const Icon = methodIcons[item]
            return (
              <button
                aria-selected={method === item}
                className={`order-payment-method${method === item ? ' is-active' : ''}`}
                key={item}
                onClick={() => setMethod(item)}
                role="tab"
                type="button"
              >
                <Icon size={15} /> {labels[item]}
              </button>
            )
          })}
        </div>
      )}
      {method === 'khqr' ? (
        <KhqrPaymentPanel
          autoPoll={autoPoll}
          disabled={disabled}
          onStatusChange={onStatusChange}
          order={order}
          qrSize={qrSize}
        />
      ) : (
        <HostedPaymentPanel
          autoPoll={autoPoll && order.paymentMethod === method}
          cancelled={cardCancelled}
          disabled={disabled}
          key={method}
          method={method}
          onStatusChange={onStatusChange}
          order={order}
          starsPerUsd={config?.methods.telegram.starsPerUsd}
        />
      )}
    </div>
  )
}
