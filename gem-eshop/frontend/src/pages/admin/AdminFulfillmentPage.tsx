import { useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle2, Copy, PackageCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { FilterBar } from '../../components/panel/FilterBar'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import type { PendingDelivery } from '../../types/admin'
import { formatAmount, timeAgo } from '../../utils/format'
import { methodName } from './adminLabels'

const FILTERS = ['q'] as const

/** One paid line waiting for delivery, with an inline delivery form. */
function QueueItem({ item, onDone }: { item: PendingDelivery; onDone: (lineId: string) => void }) {
  const [data, setData] = useState(item.draft ?? '')
  const [saved, setSaved] = useState(false)
  const { pending, error, run } = useAction()

  async function deliver(event: FormEvent) {
    event.preventDefault()
    if (await run(() => adminApi.deliverItem(item.orderId, item.lineId, { status: 'Delivered', data }))) onDone(item.lineId)
  }

  async function saveDraft() {
    setSaved(false)
    if (await run(() => adminApi.deliverItem(item.orderId, item.lineId, { status: 'Pending', data }))) setSaved(true)
  }

  return (
    <li className="queue-item">
      <div className="queue-item-info">
        <b>{item.productName}</b>
        <small>
          <Link className="panel-link" to={`/admin/orders/${item.orderId}`}>#{item.orderId}</Link>
          {' · '}{item.customerName} · {item.customerEmail}
        </small>
        <small>{formatAmount(item.unitPrice)} · {methodName(item.paymentMethod)} · paid {timeAgo(item.paidAt)}</small>
        {item.playerId && (
          <span className="queue-player">
            Player ID <code>{item.playerId}</code>
            <button aria-label="Copy player ID" className="panel-icon-button" onClick={() => void navigator.clipboard?.writeText(item.playerId!)} title="Copy" type="button">
              <Copy size={13} />
            </button>
          </span>
        )}
      </div>
      <form className="queue-item-form" onSubmit={(event) => void deliver(event)}>
        <textarea
          aria-label={`Delivery details for order ${item.orderId}`}
          maxLength={5000}
          onChange={(event) => { setData(event.target.value); setSaved(false) }}
          placeholder={item.playerId ? 'Optional note, e.g. "Top-up sent"' : 'Code, key or link for the customer'}
          rows={2}
          value={data}
        />
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="delivery-form-actions">
          {saved && <small className="panel-muted">Draft saved</small>}
          <button className="panel-button panel-button-small" disabled={pending || !data.trim()} onClick={() => void saveDraft()} type="button">Save draft</button>
          <button className="panel-button panel-button-primary panel-button-small" disabled={pending} type="submit">
            <CheckCircle2 size={13} aria-hidden="true" /> Mark delivered
          </button>
        </div>
      </form>
    </li>
  )
}

/** Every paid item still waiting for delivery, oldest payment first. */
export function AdminFulfillmentPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { q: filters.q, page: filters.page, pageSize: 30 }
  const { data, loading, error, reload, setData } = useAsync(() => adminApi.fulfillment(query), JSON.stringify(query))

  function done(lineId: string) {
    if (!data) return
    setData({ ...data, items: data.items.filter((item) => item.lineId !== lineId), total: data.total - 1 })
  }

  return (
    <>
      <PanelHeader
        actions={<RefreshButton autoKey="fulfillment" loading={loading} onRefresh={reload} />}
        crumb="Fulfillment"
        description="Paid items waiting for delivery, oldest first. Customers see what you send on their order page."
        title={<>Fulfillment {data && data.total > 0 && <span className="panel-count">{data.total}</span>}</>}
      />
      <FilterBar
        noun="item"
        onChange={setFilters}
        search={{ placeholder: 'Order #, customer, product or player ID' }}
        total={data?.total}
        values={filters}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <section className="panel-card panel-card-flush">
            {data.items.length ? (
              <ul className="queue-list">
                {data.items.map((item) => <QueueItem item={item} key={item.lineId} onDone={done} />)}
              </ul>
            ) : <EmptyState icon={<PackageCheck size={20} />} title="All caught up: nothing waiting for delivery" />}
            <Pagination onPage={(page) => setFilters({ page })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
    </>
  )
}
