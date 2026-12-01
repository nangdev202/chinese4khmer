import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, CircleHelp, ClipboardList, Heart, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AccountPageFrame } from '../components/AccountPageFrame'
import { PageLoading } from '../components/PageLoading'
import type { Product, StoreCustomer, StoreOrder } from '../types/store'
import { useLanguage } from '../useLanguage'
import { apiRequest } from '../utils/api'
import { formatPrice } from '../utils/formatPrice'

type ProfilePageProps = {
  onCustomerUpdated: (customer: StoreCustomer) => void
}

type ProfileActivity = {
  orderCount: number
  awaitingPaymentCount: number
  paidTotal: number
  savedProductCount: number
}

export function ProfilePage({ onCustomerUpdated }: ProfilePageProps) {
  const { t } = useLanguage()
  const [customer, setCustomer] = useState<StoreCustomer | null>(null)
  const [activity, setActivity] = useState<ProfileActivity | null>(null)
  const [activityError, setActivityError] = useState('')
  const [activityLoading, setActivityLoading] = useState(true)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const customerId = customer?.id

  useEffect(() => {
    apiRequest<{ user: StoreCustomer }>('/auth/me')
      .then(({ user }) => {
        setCustomer(user)
        setName(user.name)
        setEmail(user.email)
      })
      .catch((requestError: unknown) => {
        setError(requestError instanceof Error ? requestError.message : t('accountLoginDescription'))
      })
  }, [t])

  useEffect(() => {
    if (!customerId) return

    let active = true

    Promise.all([
      apiRequest<{ orders: StoreOrder[] }>('/orders'),
      apiRequest<{ products: Product[] }>('/wishlist'),
    ])
      .then(([{ orders }, { products }]) => {
        if (!active) return
        setActivity({
          orderCount: orders.length,
          awaitingPaymentCount: orders.filter((order) => order.status === 'Awaiting payment').length,
          paidTotal: orders
            .filter((order) => order.status === 'Paid')
            .reduce((total, order) => total + order.total, 0),
          savedProductCount: products.length,
        })
      })
      .catch((requestError: unknown) => {
        if (active) {
          setActivityError(requestError instanceof Error ? requestError.message : t('accountActivityUnavailable'))
        }
      })
      .finally(() => {
        if (active) setActivityLoading(false)
      })

    return () => {
      active = false
    }
  }, [customerId, t])

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const { user } = await apiRequest<{ user: StoreCustomer }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), email: email.trim() }),
      })
      setCustomer(user)
      onCustomerUpdated(user)
      setNotice(t('profileSaved'))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save profile')
    }
  }

  return (
    <AccountPageFrame>
      <section className="account-card profile-card">
        <span className="eyebrow section-eyebrow">{t('profileTitle')}</span>
        <h1>{t('profileTitle')}</h1>
        <p className="account-description">{t('profileDescription')}</p>
        {customer ? (
          <>
            <div className="profile-overview">
              <span className="profile-overview-avatar" aria-hidden="true"><UserRound size={20} /></span>
              <div>
                <span>{t('accountType')}</span>
                <strong>{customer.isAdmin ? t('administrator') : t('customerAccount')}</strong>
              </div>
            </div>
            <section className="profile-activity" aria-labelledby="profile-activity-title">
              <h2 id="profile-activity-title">{t('profileActivityTitle')}</h2>
              <p>{t('profileActivityDescription')}</p>
              {activityError ? (
                <p className="form-error" role="alert">{activityError}</p>
              ) : activityLoading ? (
                <PageLoading inline />
              ) : activity ? (
                <div className="profile-activity-grid">
                  <article><span>{t('ordersTotalCount')}</span><strong>{activity.orderCount}</strong></article>
                  <article><span>{t('ordersAwaitingCount')}</span><strong>{activity.awaitingPaymentCount}</strong></article>
                  <article><span>{t('ordersPaidTotal')}</span><strong>{formatPrice(activity.paidTotal)}</strong></article>
                  <article><span>{t('wishlistTitle')}</span><strong>{activity.savedProductCount}</strong></article>
                </div>
              ) : null}
            </section>
            <h2 className="profile-section-title">{t('personalInformation')}</h2>
            <form className="account-form" onSubmit={(event) => void saveProfile(event)}>
              <label className="form-field">
                <span>{t('fullName')}</span>
                <input className="plain-form-input" onChange={(event) => setName(event.target.value)} required value={name} />
              </label>
              <label className="form-field">
                <span>{t('email')}</span>
                <input className="plain-form-input" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              {notice && <p className="form-success" role="status">{notice}</p>}
              <button className="button button-dark account-submit" type="submit">{t('saveProfile')}</button>
            </form>
            <section className="profile-shortcuts" aria-labelledby="profile-shortcuts-title">
              <h2 id="profile-shortcuts-title">{t('accountShortcuts')}</h2>
              <nav className="profile-shortcut-list" aria-label={t('accountShortcuts')}>
                <Link className="profile-shortcut" to="/orders">
                  <ClipboardList size={18} aria-hidden="true" />
                  <span><strong>{t('orderHistory')}</strong><small>{t('profileOrdersDescription')}</small></span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className="profile-shortcut" to="/wishlist">
                  <Heart size={18} aria-hidden="true" />
                  <span><strong>{t('wishlistTitle')}</strong><small>{t('profileWishlistDescription')}</small></span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className="profile-shortcut" to="/help">
                  <CircleHelp size={18} aria-hidden="true" />
                  <span><strong>{t('helpTitle')}</strong><small>{t('profileHelpDescription')}</small></span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </nav>
            </section>
          </>
        ) : error ? (
          <p className="form-error" role="alert">{error}</p>
        ) : (
          <PageLoading inline />
        )}
      </section>
    </AccountPageFrame>
  )
}
