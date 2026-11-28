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
  onPlaceOrder: (name: string, email: string) => StoreOrder
}

export function CheckoutPage({ items, customer, onPlaceOrder }: CheckoutPageProps) {
  const { t, categoryLabel, productName } = useLanguage()
  const navigate = useNavigate()
  const [name, setName] = useState(customer?.name ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const total = items.reduce((sum, item) => sum + item.product.price, 0)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const order = onPlaceOrder(name.trim(), email.trim())
    navigate(`/orders?created=${encodeURIComponent(order.id)}`)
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
                      {item.playerId
                        ? `${t('playerId')}: ${item.playerId}`
                        : categoryLabel(item.product.category)}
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
