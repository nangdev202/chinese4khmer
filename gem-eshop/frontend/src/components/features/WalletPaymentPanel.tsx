import { useState } from 'react'
import { Plus, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ordersApi } from '../../api'
import { useLanguage } from '../../i18n'
import type { StoreOrder } from '../../types/store'
import { formatPrice } from '../../utils/formatPrice'

type WalletPaymentPanelProps = {
  order: StoreOrder
  balance?: number
  loading?: boolean
  disabled?: boolean
  onPaid: (order: StoreOrder) => void
}

/**
 * Pays an unpaid order from the customer's wallet balance. Asks once for confirmation, since the
 * balance is debited immediately and cannot be undone from here.
 */
export function WalletPaymentPanel({ order, balance, loading, disabled, onPaid }: WalletPaymentPanelProps) {
  const { t } = useLanguage()
  const [confirming, setConfirming] = useState(false)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState<string>()

  const known = typeof balance === 'number'
  const enough = known && balance >= order.total
  const amount = formatPrice(order.total)

  async function pay() {
    setPaying(true)
    setError(undefined)
    try {
      onPaid(await ordersApi.payWithWallet(order.id))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('paymentUnavailable'))
      setConfirming(false)
    } finally {
      setPaying(false)
    }
  }

  return (
    <section className="hosted-payment" aria-label={t('walletPayment')}>
      <div className="hosted-payment-icon hosted-payment-icon-wallet" aria-hidden="true">
        <Wallet size={26} />
      </div>
      <div className="hosted-payment-body">
        <b>{t('walletPayment')}</b>
        <span className="hosted-payment-amount">{amount}</span>
        <small>
          {loading && !known ? t('walletLoadingBalance') : known ? t('walletPaymentDescription', { balance: formatPrice(balance) }) : t('paymentUnavailable')}
          {enough && <> · {t('walletBalanceAfter', { balance: formatPrice(Math.round((balance - order.total) * 100) / 100) })}</>}
        </small>
        <small>{t('walletPayHelp')}</small>
        {known && !enough && (
          <small className="hosted-payment-note">
            {t('walletShortBy', { amount: formatPrice(Math.round((order.total - balance) * 100) / 100) })}
          </small>
        )}
        {error && <span className="form-error" role="alert">{error}</span>}
        <div className="hosted-payment-actions">
          {known && !enough ? (
            <Link className="button button-dark" to="/account#wallet-topup">
              <Plus size={16} /> {t('addCredit')}
            </Link>
          ) : confirming ? (
            <>
              <button className="button button-dark" disabled={disabled || paying} onClick={() => void pay()} type="button">
                <Wallet size={16} /> {paying ? t('walletPaying') : t('walletPayConfirm', { amount })}
              </button>
              <button className="button khqr-secondary-action" disabled={paying} onClick={() => setConfirming(false)} type="button">
                {t('cancel')}
              </button>
            </>
          ) : (
            <button className="button button-dark" disabled={disabled || !enough} onClick={() => setConfirming(true)} type="button">
              <Wallet size={16} /> {t('payWithWallet', { amount })}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
