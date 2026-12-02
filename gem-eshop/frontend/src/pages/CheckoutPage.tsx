import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CreditCard, PauseCircle, Send, ShieldCheck, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AccountPageFrame } from '../components/layout/AccountPageFrame'
import { OrderPaymentPanel } from '../components/features/OrderPaymentPanel'
import { usePaymentsConfig } from '../hooks/usePaymentsConfig'
import { useStoreSettings } from '../hooks/useStoreSettings'
import type { CartItem, PaymentMethod, StoreCustomer, StoreOrder } from '../types/store'
import { useLanguage } from '../i18n'
import { formatPrice } from '../utils/formatPrice'
import { cartItemPrice } from '../utils/productOptions'
import { useAsync } from '../hooks/useAsync'
import { walletApi } from '../api'
import type { OrderPaymentMethod } from '../types/store'

type CheckoutPageProps = {
  items: CartItem[]
  customer: StoreCustomer | null
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
  onPlaceOrder: (name: string, email: string, items: CartItem[], method: OrderPaymentMethod) => Promise<StoreOrder>
}

type DeliveryDetails = {
  playerId: string
  zoneId: string
}

function getDeliveryDetails(playerId?: string): DeliveryDetails {
  const mobileLegendsIds = playerId?.match(/^(\d+)\((\d+)\)$/)
  if (mobileLegendsIds) return { playerId: mobileLegendsIds[1], zoneId: mobileLegendsIds[2] }
  return { playerId: playerId ?? '', zoneId: '' }
}

export function CheckoutPage({
  items,
  customer,
  onPaymentStatusChange,
  onPlaceOrder,
}: CheckoutPageProps) {
  const { t, categoryLabel, productName } = useLanguage()
  const [name, setName] = useState(customer?.name ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const [deliveryDetails, setDeliveryDetails] = useState<Record<number, DeliveryDetails>>(() =>
    Object.fromEntries(items.map((item, index) => [index, getDeliveryDetails(item.playerId)])),
  )
  const [deliveryError, setDeliveryError] = useState('')
  const [placedOrder, setPlacedOrder] = useState<StoreOrder | null>(null)
  const [chosenMethod, setPaymentMethod] = useState<OrderPaymentMethod>('khqr')
  const [placing, setPlacing] = useState(false)
  const paymentsConfig = usePaymentsConfig()
  const wallet = useAsync(
    () => customer ? walletApi.account() : Promise.resolve(null),
    customer?.id ?? 'signed-out',
  )
  const storeSettings = useStoreSettings()
  const orderingPaused = storeSettings?.ordering.enabled === false
  const methodEnabled = (method: PaymentMethod) =>
    method === 'khqr' ? paymentsConfig?.methods.khqr.enabled ?? true : Boolean(paymentsConfig?.methods[method].enabled)
  const walletOffered = Boolean(customer) && paymentsConfig?.methods.wallet?.enabled !== false
  // If the admin switched the chosen method off, fall back to the first one still offered.
  const offered: OrderPaymentMethod[] = [
    ...(['khqr', 'card', 'telegram'] as const).filter(methodEnabled),
    ...(walletOffered ? ['wallet' as const] : []),
  ]
  const paymentMethod = offered.includes(chosenMethod) ? chosenMethod : offered[0] ?? chosenMethod
  const starsPerUsd = paymentsConfig?.methods.telegram.starsPerUsd
  const total = items.reduce((sum, item) => sum + cartItemPrice(item), 0)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDeliveryError('')
    const invalidTopup = items.findIndex((item, index) => {
      if (item.product.category !== 'Top-up') return false
      const details = deliveryDetails[index] ?? getDeliveryDetails(item.playerId)
      if (!details.playerId.trim()) return true
      return item.product.id === 'mlbb-kh' &&
        (!/^\d+$/.test(details.playerId.trim()) || !/^\d+$/.test(details.zoneId.trim()))
    })
    if (invalidTopup !== -1) {
      setDeliveryError(
        items[invalidTopup].product.id === 'mlbb-kh'
          ? t('enterMlbbIdsToContinue')
          : t('enterPlayerIdToContinue'),
      )
      return
    }

    const orderItems = items.map((item, index) => {
      if (item.product.category !== 'Top-up') return item
      const details = deliveryDetails[index] ?? getDeliveryDetails(item.playerId)
      return {
        ...item,
        playerId: item.product.id === 'mlbb-kh'
          ? `${details.playerId.trim()}(${details.zoneId.trim()})`
          : details.playerId.trim(),
      }
    })
    setPlacing(true)
    try {
      // For cards, onPlaceOrder has already started the redirect to Stripe's payment page.
      setPlacedOrder(await onPlaceOrder(name.trim(), email.trim(), orderItems, paymentMethod))
    } catch (error) {
      setDeliveryError(error instanceof Error ? error.message : 'Unable to place order')
      setPlacing(false)
    }
  }

  return (
    <AccountPageFrame>
      {placedOrder ? (
        <div className="checkout-layout page-width">
          <section className="account-card checkout-card">
            <span className="eyebrow section-eyebrow">{t('paymentMethod')}</span>
            <h1>{t('orderSuccessTitle')}</h1>
            <OrderPaymentPanel
              autoPoll
              disabled={!customer}
              onStatusChange={onPaymentStatusChange}
              order={placedOrder}
              qrSize={220}
            />
          </section>
          <aside className="account-card checkout-summary">
            <h2>{t('orderSummary')}</h2>
            <p>{t('orderNumber')}: <b>{placedOrder.id}</b></p>
            <div className="checkout-total">
              <span>{t('orderTotal')}</span>
              <b>{formatPrice(placedOrder.total)}</b>
            </div>
            <p className="checkout-security"><ShieldCheck size={15} /> {t('secureCheckout')}</p>
            <Link
              className="checkout-back-link"
              to={`/account/orders?created=${encodeURIComponent(placedOrder.id)}`}
            >
              {t('orderHistory')} <ArrowRight size={14} />
            </Link>
          </aside>
        </div>
      ) : items.length === 0 ? (
        <section className="utility-empty account-card">
          <span className="eyebrow section-eyebrow">{t('checkoutTitle')}</span>
          <h1>{t('checkoutEmptyTitle')}</h1>
          <p>{t('checkoutEmptyDescription')}</p>
          <Link className="button button-dark" to="/">
            <ArrowLeft size={16} /> {t('startShopping')}
          </Link>
        </section>
      ) : (
        <div className="checkout-layout page-width">
          <section className="account-card checkout-card">
            <span className="eyebrow section-eyebrow">{t('checkoutTitle')}</span>
            <h1>{t('checkoutTitle')}</h1>
            <p className="account-description">{t('checkoutDescription')}</p>
            <form className="account-form" onSubmit={handleSubmit}>
              <h2 className="checkout-subheading">{t('deliveryDetails')}</h2>
              <label className="form-field">
                <span>{t('fullName')}</span>
                <input
                  autoComplete="name"
                  className="plain-form-input"
                  onChange={(event) => setName(event.target.value)}
                  required
                  value={name}
                />
              </label>
              <label className="form-field">
                <span>{t('email')}</span>
                <input
                  autoComplete="email"
                  className="plain-form-input"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </label>
              {items.map((item, index) => item.product.category === 'Top-up' && (
                <section className="checkout-delivery-group" key={`${item.product.id}-${index}`}>
                  <h2>{productName(item.product)} — {t('deliveryDetails')}</h2>
                  <label className="form-field">
                    <span>{t('playerId')}</span>
                    <input
                      autoComplete="off"
                      className="plain-form-input"
                      onChange={(event) => {
                        setDeliveryDetails((current) => ({
                          ...current,
                          [index]: {
                            ...(current[index] ?? getDeliveryDetails(item.playerId)),
                            playerId: event.target.value,
                          },
                        }))
                      }}
                      required
                      value={deliveryDetails[index]?.playerId ?? ''}
                    />
                  </label>
                  {item.product.id === 'mlbb-kh' && (
                    <label className="form-field">
                      <span>{t('zoneId')}</span>
                      <input
                        autoComplete="off"
                        className="plain-form-input"
                        onChange={(event) => {
                          setDeliveryDetails((current) => ({
                            ...current,
                            [index]: {
                              ...(current[index] ?? getDeliveryDetails(item.playerId)),
                              zoneId: event.target.value,
                            },
                          }))
                        }}
                        required
                        value={deliveryDetails[index]?.zoneId ?? ''}
                      />
                    </label>
                  )}
                </section>
              ))}
              {deliveryError && <p className="form-error" role="alert">{deliveryError}</p>}
              <fieldset className="payment-choice">
                <legend>{t('paymentMethod')}</legend>
                {methodEnabled('khqr') && (
                  <label className={paymentMethod === 'khqr' ? 'is-selected' : undefined}>
                    <input checked={paymentMethod === 'khqr'} name="payment" onChange={() => setPaymentMethod('khqr')} type="radio" value="khqr" />
                    <span className="khqr-mark">KH<span>QR</span></span>
                    <span><b>{t('khqrPayment')}</b><small>{t('khqrDescription')}</small></span>
                  </label>
                )}
                {methodEnabled('card') && (
                  <label className={paymentMethod === 'card' ? 'is-selected' : undefined}>
                    <input checked={paymentMethod === 'card'} name="payment" onChange={() => setPaymentMethod('card')} type="radio" value="card" />
                    <span className="payment-choice-icon payment-choice-card"><CreditCard size={18} /></span>
                    <span><b>{t('cardPayment')}</b><small>{t('cardDescription')}</small></span>
                  </label>
                )}
                {methodEnabled('telegram') && (
                  <label className={paymentMethod === 'telegram' ? 'is-selected' : undefined}>
                    <input checked={paymentMethod === 'telegram'} name="payment" onChange={() => setPaymentMethod('telegram')} type="radio" value="telegram" />
                    <span className="payment-choice-icon payment-choice-telegram"><Send size={17} /></span>
                    <span>
                      <b>{t('telegramPayment')}</b>
                      <small>
                        {t('telegramDescription')}
                        {starsPerUsd ? ` (≈ ⭐ ${Math.max(1, Math.ceil(total * starsPerUsd)).toLocaleString('en-US')})` : ''}
                      </small>
                    </span>
                  </label>
                )}
                {walletOffered && (
                  <label className={paymentMethod === 'wallet' ? 'is-selected' : undefined}>
                    <input
                      checked={paymentMethod === 'wallet'}
                      disabled={wallet.loading || !wallet.data || wallet.data.balance < total}
                      name="payment"
                      onChange={() => setPaymentMethod('wallet')}
                      type="radio"
                      value="wallet"
                    />
                    <span className="payment-choice-icon"><Wallet size={18} /></span>
                    <span>
                      <b>{t('walletPayment')}</b>
                      <small>{t('walletPaymentDescription', { balance: formatPrice(wallet.data?.balance ?? 0) })}</small>
                    </span>
                  </label>
                )}
              </fieldset>
              {wallet.error && <p className="form-error" role="alert">{wallet.error}</p>}
              {paymentMethod === 'wallet' && wallet.data && wallet.data.balance < total && (
                <p className="form-error" role="alert">{t('walletInsufficient')}</p>
              )}
              <p className="demo-notice">
                {paymentMethod === 'wallet'
                  ? t('walletAfterOrderNotice')
                  : paymentMethod === 'card'
                  ? t('cardAfterOrderNotice')
                  : paymentMethod === 'telegram' ? t('telegramAfterOrderNotice') : t('paymentQrAfterOrderNotice')}
              </p>
              {orderingPaused && (
                <p className="ordering-paused" role="status">
                  <PauseCircle size={18} aria-hidden="true" />
                  <span><b>{t('orderingPausedTitle')}</b>{storeSettings?.ordering.message}</span>
                </p>
              )}
              <button className="button button-dark account-submit" disabled={placing || orderingPaused} type="submit">
                {placing
                  ? paymentMethod === 'card' ? t('redirectingToPayment') : t('placingOrder')
                  : <>{t('placeOrder')} <ArrowRight size={16} /></>}
              </button>
            </form>
          </section>
          <aside className="account-card checkout-summary">
            <h2>{t('orderSummary')}</h2>
            <ul>
              {items.map((item, index) => (
                <li key={`${item.product.id}-${index}`}>
                  <span>
                    <b>{productName(item.product)}</b>
                    <small>
                      {[item.optionName, item.playerId ? `${t('playerId')}: ${item.playerId}` : categoryLabel(item.product.category)]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <strong>{formatPrice(cartItemPrice(item))}</strong>
                </li>
              ))}
            </ul>
            <div className="checkout-total">
              <span>{t('subtotal')}</span>
              <b>{formatPrice(total)}</b>
            </div>
            <p className="checkout-security"><ShieldCheck size={15} /> {t('secureCheckout')}</p>
            <Link className="checkout-back-link" to="/"><ArrowLeft size={14} /> {t('backToStore')}</Link>
          </aside>
        </div>
      )}
    </AccountPageFrame>
  )
}
