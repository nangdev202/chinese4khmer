import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, CreditCard, Info, LifeBuoy, Lock, PackageCheck, PauseCircle, QrCode, Send, ShieldCheck, ShoppingBag, Tag, Wallet, X, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AccountPageFrame } from '../components/layout/AccountPageFrame'
import { OrderPaymentPanel } from '../components/features/OrderPaymentPanel'
import { CheckoutInvoice } from '../components/features/CheckoutInvoice'
import { ProductArt } from '../components/ui/ProductArt'
import { saveGameIds, savedGameId } from '../utils/savedGameIds'
import { usePaymentsConfig } from '../hooks/usePaymentsConfig'
import { useStoreSettings } from '../hooks/useStoreSettings'
import type { CartItem, CartQuote, PaymentMethod, StoreCustomer, StoreOrder } from '../types/store'
import { useLanguage } from '../i18n'
import { formatPrice } from '../utils/formatPrice'
import { cartItemPrice } from '../utils/productOptions'
import { useAsync } from '../hooks/useAsync'
import { ordersApi, walletApi } from '../api'
import type { OrderPaymentMethod } from '../types/store'

type CheckoutPageProps = {
  items: CartItem[]
  customer: StoreCustomer | null
  onPaymentStatusChange: (orderId: string, status: StoreOrder['status']) => void
  onPlaceOrder: (name: string, email: string, items: CartItem[], method: OrderPaymentMethod, promotionCode?: string) => Promise<StoreOrder>
}

const CODE_MESSAGE_KEYS = {
  unknown: 'codeUnknown',
  expired: 'codeExpired',
  not_started: 'codeNotStarted',
  paused: 'codePaused',
  min_order: 'codeMinOrder',
  no_items: 'codeNoItems',
  used_up: 'codeUsedUp',
  customer_limit: 'codeCustomerLimit',
} as const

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
    Object.fromEntries(items.map((item, index) => [
      index,
      getDeliveryDetails(item.playerId ?? (item.product.category === 'Top-up' ? savedGameId(item.product.id) : undefined)),
    ])),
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
  const estimate = items.reduce((sum, item) => sum + cartItemPrice(item), 0)
  const [codeInput, setCodeInput] = useState('')
  const [appliedCode, setAppliedCode] = useState('')
  // Server prices: sales that started or ended since the cart was filled, plus the promo code.
  const quoteKey = JSON.stringify([items.map((item) => [item.product.id, item.optionId]), appliedCode])
  const priced = useAsync<CartQuote | null>(
    () => items.length ? ordersApi.quote(items, appliedCode || undefined) : Promise.resolve(null),
    quoteKey,
  )
  const quote = priced.data
  const codeStatus = appliedCode ? quote?.code : undefined
  const codeProblem = codeStatus && codeStatus.status !== 'applied'
    ? codeStatus.status === 'invalid'
      ? t(CODE_MESSAGE_KEYS[codeStatus.reason as keyof typeof CODE_MESSAGE_KEYS] ?? 'codeUnknown', {
          amount: formatPrice(codeStatus.minOrderAmount ?? 0),
        })
      : t('codeNotBetter')
    // The cart itself could not be priced (e.g. an item is no longer for sale): say why instead of ignoring the click.
    : appliedCode && priced.error ? priced.error : ''
  // Only send a code the server accepted, so a code that stopped applying never blocks the order.
  const usableCode = codeStatus?.status === 'applied' ? appliedCode : undefined
  const total = quote?.total ?? estimate

  function applyCode(event?: FormEvent) {
    event?.preventDefault()
    setAppliedCode(codeInput.trim().toUpperCase())
  }

  function removeCode() {
    setAppliedCode('')
    setCodeInput('')
  }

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
      const order = await onPlaceOrder(name.trim(), email.trim(), orderItems, paymentMethod, usableCode)
      // Remember the game IDs so the next top-up for the same game is pre-filled.
      saveGameIds(orderItems.map((item) => ({ productId: item.product.id, playerId: item.playerId })))
      setPlacedOrder(order)
    } catch (error) {
      setDeliveryError(error instanceof Error ? error.message : 'Unable to place order')
      setPlacing(false)
    }
  }

  const step = !placedOrder ? 1 : placedOrder.status === 'Paid' ? 3 : 2
  const walletBalance = wallet.data?.balance
  const walletShort = typeof walletBalance === 'number' && walletBalance < total
  const itemCount = items.length
  const hasTopups = items.some((item) => item.product.category === 'Top-up')
  const methodOptions = [
    methodEnabled('khqr') && {
      id: 'khqr' as const, icon: <QrCode size={19} />, label: t('khqrPayment'), hint: t('methodHintKhqr'),
    },
    methodEnabled('card') && {
      id: 'card' as const, icon: <CreditCard size={19} />, label: t('cardPayment'), hint: t('methodHintCard'),
    },
    methodEnabled('telegram') && {
      id: 'telegram' as const, icon: <Send size={18} />, label: t('telegramPayment'),
      hint: starsPerUsd
        ? `${t('methodHintTelegram')} · ≈ ⭐ ${Math.max(1, Math.ceil(total * starsPerUsd)).toLocaleString('en-US')}`
        : t('methodHintTelegram'),
    },
    walletOffered && {
      id: 'wallet' as const, icon: <Wallet size={19} />, label: t('walletPayment'),
      hint: wallet.loading && walletBalance === undefined
        ? t('walletLoadingBalance')
        : t(walletShort ? 'methodHintWalletShort' : 'methodHintWallet', { balance: formatPrice(walletBalance ?? 0) }),
      disabled: wallet.loading || walletBalance === undefined || walletShort,
      instant: !walletShort && walletBalance !== undefined,
    },
  ].filter((option): option is Exclude<typeof option, false> => Boolean(option))
  const notice = paymentMethod === 'wallet'
    ? t('walletAfterOrderNotice')
    : paymentMethod === 'card'
      ? t('cardAfterOrderNotice')
      : paymentMethod === 'telegram' ? t('telegramAfterOrderNotice') : t('paymentQrAfterOrderNotice')

  const steps = (
    <ol className="checkout-steps page-width" aria-label={t('checkoutTitle')}>
      {([t('checkoutStepDetails'), t('checkoutStepPay'), t('checkoutStepDone')]).map((label, index) => {
        const number = index + 1
        const state = number < step ? 'is-done' : number === step ? 'is-current' : ''
        return (
          <li aria-current={number === step ? 'step' : undefined} className={state} key={label}>
            <span className="checkout-step-dot">{number < step ? <Check size={13} strokeWidth={3} /> : number}</span>
            <span className="checkout-step-label">{label}</span>
          </li>
        )
      })}
    </ol>
  )

  return (
    <AccountPageFrame>
      {placedOrder ? (
        <div className="checkout-page">
          {steps}
          <div className="checkout-layout page-width">
            <section className="account-card checkout-card checkout-pay-card">
              <div className="checkout-placed-head">
                <span className="checkout-placed-icon" aria-hidden="true"><PackageCheck size={22} /></span>
                <div>
                  <span className="eyebrow section-eyebrow">{t('orderTitle', { id: placedOrder.id })}</span>
                  <h1>{t('orderSuccessTitle')}</h1>
                  <p className="account-description">{t('checkoutPayNowHint', { amount: formatPrice(placedOrder.total) })}</p>
                </div>
              </div>
              <OrderPaymentPanel
                autoPoll
                disabled={!customer}
                onStatusChange={(orderId, status) => {
                  setPlacedOrder((current) => (current && current.id === orderId ? { ...current, status } : current))
                  onPaymentStatusChange(orderId, status)
                }}
                order={placedOrder}
                qrSize={220}
              />
            </section>
            <CheckoutInvoice order={placedOrder} signedIn={Boolean(customer)} />
          </div>
        </div>
      ) : items.length === 0 ? (
        <section className="utility-empty account-card checkout-empty">
          <span className="checkout-empty-icon" aria-hidden="true"><ShoppingBag size={26} /></span>
          <h1>{t('checkoutEmptyTitle')}</h1>
          <p>{t('checkoutEmptyDescription')}</p>
          <Link className="button button-dark" to="/">
            <ArrowLeft size={16} /> {t('startShopping')}
          </Link>
        </section>
      ) : (
        <div className="checkout-page">
          {steps}
          <div className="checkout-layout page-width">
            <form className="checkout-form" id="checkout-form" onSubmit={handleSubmit}>
              <header className="checkout-head">
                <span className="eyebrow section-eyebrow"><Lock size={12} aria-hidden="true" /> {t('checkoutTitle')}</span>
                <h1>{t('checkoutHeading')}</h1>
                <p className="account-description">{t('checkoutDescription')}</p>
              </header>

              {orderingPaused && (
                <p className="ordering-paused" role="status">
                  <PauseCircle size={18} aria-hidden="true" />
                  <span><b>{t('orderingPausedTitle')}</b>{storeSettings?.ordering.message}</span>
                </p>
              )}

              <section className="checkout-section">
                <h2 className="checkout-section-title"><span>1</span> {t('deliveryDetails')}</h2>
                <p className="checkout-section-hint">{t('checkoutContactHint')}</p>
                <div className="checkout-fields">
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
                </div>
              </section>

              {hasTopups && (
                <section className="checkout-section">
                  <h2 className="checkout-section-title"><span>2</span> {t('checkoutGameAccount')}</h2>
                  <p className="checkout-section-hint">{t('checkoutGameAccountHint')}</p>
                  {items.map((item, index) => item.product.category === 'Top-up' && (
                    <div className="checkout-delivery-group" key={`${item.product.id}-${index}`}>
                      <div className="checkout-delivery-product">
                        <ProductArt compact product={item.product} />
                        <span>
                          <b>{productName(item.product)}</b>
                          {item.optionName && <small>{item.optionName}</small>}
                        </span>
                      </div>
                      <div className={`checkout-fields${item.product.id === 'mlbb-kh' ? '' : ' checkout-fields-single'}`}>
                        <label className="form-field">
                          <span>{t('playerId')}</span>
                          <input
                            autoComplete="off"
                            className="plain-form-input"
                            inputMode={item.product.id === 'mlbb-kh' ? 'numeric' : undefined}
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
                              inputMode="numeric"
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
                      </div>
                    </div>
                  ))}
                </section>
              )}

              <section className="checkout-section">
                <h2 className="checkout-section-title"><span>{hasTopups ? 3 : 2}</span> {t('paymentMethod')}</h2>
                <fieldset className="checkout-methods">
                  <legend className="sr-only">{t('paymentMethod')}</legend>
                  {methodOptions.map((option) => (
                    <label
                      className={`checkout-method checkout-method-${option.id}${paymentMethod === option.id ? ' is-selected' : ''}${'disabled' in option && option.disabled ? ' is-disabled' : ''}`}
                      key={option.id}
                    >
                      <input
                        checked={paymentMethod === option.id}
                        disabled={'disabled' in option ? option.disabled : false}
                        name="payment"
                        onChange={() => setPaymentMethod(option.id)}
                        type="radio"
                        value={option.id}
                      />
                      <span className="checkout-method-icon" aria-hidden="true">{option.icon}</span>
                      <span className="checkout-method-text">
                        <b>{option.label}</b>
                        <small>{option.hint}</small>
                      </span>
                      <span className="checkout-method-check" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>
                      {'instant' in option && option.instant && <span className="checkout-method-tag">{t('methodInstant')}</span>}
                    </label>
                  ))}
                </fieldset>
                {walletOffered && walletShort && (
                  <p className="checkout-wallet-short">
                    <Wallet size={14} aria-hidden="true" />
                    {t('walletShortBy', { amount: formatPrice(Math.round((total - (walletBalance ?? 0)) * 100) / 100) })}
                    <Link to="/account#wallet-topup">{t('addCredit')}</Link>
                  </p>
                )}
                {wallet.error && <p className="form-error" role="alert">{wallet.error}</p>}
                <p className="checkout-notice"><Info size={14} aria-hidden="true" /> {notice}</p>
              </section>

              {deliveryError && <p className="form-error checkout-error" role="alert">{deliveryError}</p>}
              <button className="button button-dark account-submit checkout-submit" disabled={placing || orderingPaused} type="submit">
                {placing
                  ? paymentMethod === 'card' ? t('redirectingToPayment') : t('placingOrder')
                  : <><Lock size={15} aria-hidden="true" /> {t('checkoutPlaceOrderTotal', { amount: formatPrice(total) })} <ArrowRight size={16} /></>}
              </button>
              <p className="checkout-terms">{t('checkoutTerms')}</p>
            </form>

            <aside className="account-card checkout-summary">
              <div className="checkout-summary-head">
                <h2>{t('orderSummary')}</h2>
                <span>{t('checkoutItemsCount', { count: itemCount })}</span>
              </div>
              <ul>
                {items.map((item, index) => {
                  const line = quote?.lines[index]
                  return (
                    <li key={`${item.product.id}-${index}`}>
                      <ProductArt compact product={item.product} />
                      <span>
                        <b>{productName(item.product)}</b>
                        <small>
                          {[item.optionName, item.playerId ? `${t('playerId')}: ${item.playerId}` : categoryLabel(item.product.category)]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </span>
                      <strong className={line && line.listPrice > line.unitPrice ? 'is-sale' : undefined}>
                        {formatPrice(line?.unitPrice ?? cartItemPrice(item))}
                        {line && line.listPrice > line.unitPrice && <s>{formatPrice(line.listPrice)}</s>}
                      </strong>
                    </li>
                  )
                })}
              </ul>
              <form className="checkout-coupon" onSubmit={applyCode}>
                <label htmlFor="checkout-coupon-input"><Tag size={14} aria-hidden="true" /> {t('couponLabel')}</label>
                {codeStatus?.status === 'applied' ? (
                  <p className="checkout-coupon-applied">
                    <span>{t('codeApplied', { code: appliedCode })}</span>
                    <button aria-label={t('removeCode')} className="checkout-coupon-remove" onClick={removeCode} type="button"><X size={14} /></button>
                  </p>
                ) : (
                  <div className="checkout-coupon-row">
                    <input
                      autoComplete="off"
                      id="checkout-coupon-input"
                      maxLength={30}
                      onChange={(event) => setCodeInput(event.target.value.toUpperCase())}
                      placeholder={t('couponPlaceholder')}
                      value={codeInput}
                    />
                    <button className="button button-light" disabled={!codeInput.trim() || priced.loading} type="submit">{t('applyCode')}</button>
                  </div>
                )}
                {codeProblem && <p className="checkout-coupon-error" role="alert">{codeProblem}</p>}
              </form>
              <div className="checkout-breakdown">
                <div><span>{t('subtotal')}</span><b>{formatPrice(quote?.listSubtotal ?? estimate)}</b></div>
                {quote && quote.saleSavings > 0 && <div className="is-saving"><span>{t('saleSavings')}</span><b>−{formatPrice(quote.saleSavings)}</b></div>}
                {quote?.discount && (
                  <div className="is-saving">
                    <span>{quote.discount.code ? `${t('discountLine')} · ${quote.discount.code}` : quote.discount.name}</span>
                    <b>−{formatPrice(quote.discount.amount)}</b>
                  </div>
                )}
                <div><span>{t('checkoutDeliveryFee')}</span><b>{t('checkoutFree')}</b></div>
              </div>
              <div className="checkout-total">
                <span>{t('orderTotal')}<small>USD</small></span>
                <b>{formatPrice(total)}</b>
              </div>
              {quote && quote.listSubtotal > quote.total && (
                <p className="checkout-you-save">{t('youSave', { amount: formatPrice(quote.listSubtotal - quote.total) })}</p>
              )}
              <ul className="checkout-trust">
                <li><ShieldCheck size={15} aria-hidden="true" /> {t('secureCheckout')}</li>
                <li><Zap size={15} aria-hidden="true" /> {t('trustInstantDelivery')}</li>
                <li><LifeBuoy size={15} aria-hidden="true" /> {t('trustSupport')}</li>
              </ul>
              <Link className="checkout-back-link" to="/"><ArrowLeft size={14} /> {t('backToStore')}</Link>
            </aside>
          </div>

          <div className="checkout-mobile-bar">
            <span>
              <small>{t('orderTotal')}</small>
              <b>{formatPrice(total)}</b>
            </span>
            <button className="button button-dark" disabled={placing || orderingPaused} form="checkout-form" type="submit">
              {placing ? t('placingOrder') : t('placeOrder')} <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}
    </AccountPageFrame>
  )
}
