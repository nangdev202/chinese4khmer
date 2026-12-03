import { useState } from 'react'
import { CreditCard, QrCode, Send, Wallet } from 'lucide-react'
import { usePaymentsConfig } from '../../hooks/usePaymentsConfig'
import { useLanguage } from '../../i18n'
import type { PaymentMethod, StoreOrder } from '../../types/store'
import { HostedPaymentPanel } from './HostedPaymentPanel'
import { KhqrPaymentPanel } from './KhqrPaymentPanel'
import { WalletPaymentPanel } from './WalletPaymentPanel'
import { formatPrice } from '../../utils/formatPrice'

type PanelMethod = PaymentMethod | 'wallet'

type OrderPaymentPanelProps = {
  order: StoreOrder
  disabled?: boolean
  autoPoll?: boolean
  qrSize?: number
  /** Customer returned from Stripe with "cancel". */
  cardCancelled?: boolean
  onStatusChange?: (orderId: string, status: StoreOrder['status']) => void
  /**
   * Offers "pay from wallet" when given (purchases only, while wallet payments are on).
   * `onPaid` receives the order the API returned after debiting the wallet.
   */
  wallet?: {
    enabled: boolean
    balance?: number
    loading?: boolean
    onPaid: (order: StoreOrder) => void
  }
}

const methodIcons = { khqr: QrCode, card: CreditCard, telegram: Send, wallet: Wallet }
const hintKeys = { khqr: 'methodHintKhqr', card: 'methodHintCard', telegram: 'methodHintTelegram' } as const

/**
 * Pays one order with the method the customer chose at checkout, and lets them switch to another
 * enabled method while it is unpaid (e.g. from KHQR to card, or to their wallet balance).
 */
export function OrderPaymentPanel({
  order,
  disabled,
  autoPoll,
  qrSize,
  cardCancelled,
  onStatusChange,
  wallet,
}: OrderPaymentPanelProps) {
  const { t } = useLanguage()
  const config = usePaymentsConfig()
  const [method, setMethod] = useState<PanelMethod>(order.paymentMethod === 'wallet' || order.paymentMethod === 'cash' ? 'khqr' : order.paymentMethod ?? 'khqr')

  const walletOffered = Boolean(wallet?.enabled) && order.orderType !== 'wallet_topup'
  const enabled: PanelMethod[] = [
    ...(['khqr', 'card', 'telegram'] as const).filter((item) =>
      item === method || (config ? config.methods[item].enabled : item === 'khqr')),
    ...(walletOffered ? ['wallet' as const] : []),
  ]
  const active: PanelMethod = method === 'wallet' && !walletOffered ? 'khqr' : method
  const labels: Record<PanelMethod, string> = {
    khqr: t('khqrPayment'),
    card: t('cardPayment'),
    telegram: t('telegramPayment'),
    wallet: t('walletPayment'),
  }

  return (
    <div className="order-payment">
      {order.status === 'Awaiting payment' && enabled.length > 1 && (
        <div className="order-payment-methods" role="tablist" aria-label={t('paymentMethod')}>
          {enabled.map((item) => {
            const Icon = methodIcons[item]
            const walletKnown = item === 'wallet' && typeof wallet?.balance === 'number'
            const affordable = walletKnown && wallet!.balance! >= order.total
            return (
              <button
                aria-selected={active === item}
                className={`order-payment-method order-payment-method-${item}${active === item ? ' is-active' : ''}${walletKnown && !affordable ? ' is-short' : ''}`}
                key={item}
                onClick={() => setMethod(item)}
                role="tab"
                type="button"
              >
                <span className="order-payment-method-icon" aria-hidden="true"><Icon size={18} /></span>
                <span className="order-payment-method-text">
                  <b>{labels[item]}</b>
                  <small>
                    {item === 'wallet'
                      ? walletKnown
                        ? t(affordable ? 'methodHintWallet' : 'methodHintWalletShort', { balance: formatPrice(wallet!.balance!) })
                        : t('walletLoadingBalance')
                      : t(hintKeys[item])}
                  </small>
                </span>
                {affordable && <span className="order-payment-method-tag">{t('methodInstant')}</span>}
              </button>
            )
          })}
        </div>
      )}
      {active === 'wallet' && wallet ? (
        <WalletPaymentPanel
          balance={wallet.balance}
          disabled={disabled}
          loading={wallet.loading}
          onPaid={(paid) => {
            wallet.onPaid(paid)
            onStatusChange?.(paid.id, paid.status)
          }}
          order={order}
        />
      ) : active === 'khqr' ? (
        <KhqrPaymentPanel
          autoPoll={autoPoll}
          disabled={disabled}
          onStatusChange={onStatusChange}
          order={order}
          qrSize={qrSize}
        />
      ) : (
        <HostedPaymentPanel
          autoPoll={autoPoll && order.paymentMethod === active}
          cancelled={cardCancelled}
          disabled={disabled}
          key={active}
          method={active as 'card' | 'telegram'}
          onStatusChange={onStatusChange}
          order={order}
          starsPerUsd={config?.methods.telegram.starsPerUsd}
        />
      )}
    </div>
  )
}
