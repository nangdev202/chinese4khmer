import { useEffect, useState } from 'react'
import type { StoreOrder } from '../types/store'
import { AccountPageFrame } from '../components/AccountPageFrame'
import { PageLoading } from '../components/PageLoading'
import { useLanguage } from '../useLanguage'
import { apiRequest } from '../utils/api'
import { formatPrice } from '../utils/formatPrice'

export function AdminPage() {
  const { t } = useLanguage()
  const [orders, setOrders] = useState<StoreOrder[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiRequest<{ orders: StoreOrder[] }>('/admin/orders')
      .then(({ orders: result }) => setOrders(result))
      .catch((requestError: unknown) => setError(
        requestError instanceof Error && requestError.message.includes('Administrator')
          ? t('adminPermissionRequired')
          : requestError instanceof Error ? requestError.message : 'Unable to load orders',
      ))
      .finally(() => setLoading(false))
  }, [t])

  async function updateStatus(orderId: string, status: StoreOrder['status']) {
    setError('')
    try {
      const { order } = await apiRequest<{ order: StoreOrder }>(
        `/admin/orders/${encodeURIComponent(orderId)}/status`,
        { method: 'PATCH', body: JSON.stringify({ status }) },
      )
      setOrders((current) => current.map((item) => item.id === order.id ? order : item))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update order')
    }
  }

  return (
    <AccountPageFrame>
      <section className="orders-page page-width admin-page">
        <span className="eyebrow section-eyebrow">{t('adminTitle')}</span>
        <h1>{t('adminTitle')}</h1>
        <p className="account-description">{t('adminDescription')}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="admin-order-list">
          {orders.map((order) => (
            <article className="order-card admin-order-card" key={order.id}>
              <div>
                <b>{order.id}</b>
                <span>{order.name} · {order.email}</span>
                <strong>{formatPrice(order.total)}</strong>
              </div>
              <label className="form-field">
                <span>{t('orderStatus')}</span>
                <select
                  className="plain-form-input"
                  onChange={(event) => {
                    const status = event.target.value
                    if (status === 'Awaiting payment' || status === 'Paid' || status === 'Failed') {
                      void updateStatus(order.id, status)
                    }
                  }}
                  value={order.status}
                >
                  <option value="Awaiting payment">{t('statusPending')}</option>
                  <option value="Paid">{t('statusPaid')}</option>
                  <option value="Failed">{t('statusFailed')}</option>
                </select>
              </label>
            </article>
          ))}
          {!orders.length && loading && <PageLoading inline />}
        </div>
      </section>
    </AccountPageFrame>
  )
}
