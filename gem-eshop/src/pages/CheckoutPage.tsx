import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { AccountPageFrame } from '../components/AccountPageFrame'
import type { CartItem, StoreCustomer, StoreOrder } from '../types/store'
import { useLanguage } from '../useLanguage'
import { formatPrice } from '../utils/formatPrice'

type CheckoutPageProps = {
  items: CartItem[]
  customer: StoreCustomer | null
  onPlaceOrder: (name: string, email: string, items: CartItem[]) => Promise<StoreOrder>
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

export function CheckoutPage({ items, customer, onPlaceOrder }: CheckoutPageProps) {
  const { t, categoryLabel, productName } = useLanguage()
  const navigate = useNavigate()
  const [name, setName] = useState(customer?.name ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const [deliveryDetails, setDeliveryDetails] = useState<Record<number, DeliveryDetails>>(() =>
    Object.fromEntries(items.map((item, index) => [index, getDeliveryDetails(item.playerId)])),
  )
  const [deliveryError, setDeliveryError] = useState('')
  const total = items.reduce((sum, item) => sum + item.product.price, 0)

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
    try {
      const order = await onPlaceOrder(name.trim(), email.trim(), orderItems)
      navigate(`/orders?created=${encodeURIComponent(order.id)}`)
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Unable to place order')
    }
  }

  return (
    <AccountPageFrame>
      {items.length === 0 ? (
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
                <label>
                  <input defaultChecked name="payment" type="radio" value="khqr" />
                  <span className="khqr-mark">KH<span>QR</span></span>
                  <span><b>{t('khqrPayment')}</b><small>{t('khqrDescription')}</small></span>
                </label>
              </fieldset>
              <p className="demo-notice">{t('demoPaymentNotice')}</p>
              <button className="button button-dark account-submit" type="submit">
                {t('placeOrder')} <ArrowRight size={16} />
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
                  <strong>{formatPrice(item.product.price)}</strong>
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
