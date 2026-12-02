import { Activity } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { SearchBox } from '../../components/panel/SearchBox'
import { useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import { formatDateTime } from '../../utils/format'
import { describeAdminEvent } from './adminLabels'

const FILTERS = ['type', 'source', 'q'] as const

const TYPES = [
  { value: '', label: 'All events' },
  { value: 'order.created', label: 'New orders' },
  { value: 'payment.', label: 'All payment events' },
  { value: 'payment.paid', label: 'Payments received' },
  { value: 'payment.failed', label: 'Payments failed' },
  { value: 'payment.mismatch', label: 'Payment mismatches' },
  { value: 'payment.refunded', label: 'Refunds' },
  { value: 'order.status_changed', label: 'Status changes' },
  { value: 'order.delivered', label: 'Deliveries' },
]

const SOURCES = ['customer', 'admin', 'bakong', 'stripe', 'telegram', 'reconciler', 'system']

/** Store-wide audit log of order, payment and delivery events. */
export function AdminActivityPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { type: filters.type, source: filters.source, q: filters.q, page: filters.page, pageSize: 40 }
  const { data, loading, error, reload } = useAsync(() => adminApi.activity(query), JSON.stringify(query))

  return (
    <>
      <PanelHeader description="Everything that happened to orders: payments, deliveries and admin changes, with who did it." title="Activity log" />
      <div className="panel-toolbar">
        <SearchBox onChange={(q) => setFilters({ q })} placeholder="Order #, customer or message" value={filters.q} />
        <select aria-label="Event type" className="panel-select" onChange={(event) => setFilters({ type: event.target.value })} value={filters.type}>
          {TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
        <select aria-label="Source" className="panel-select" onChange={(event) => setFilters({ source: event.target.value })} value={filters.source}>
          <option value="">Any source</option>
          {SOURCES.map((source) => <option key={source} value={source}>{source}</option>)}
        </select>
      </div>
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <section className={`panel-card panel-card-flush${loading ? ' is-refreshing' : ''}`}>
            {data.items.length ? (
              <ul className="activity-list">
                {data.items.map((event) => {
                  const entry = describeAdminEvent(event)
                  return (
                    <li className={`activity-item activity-${entry.tone ?? (event.type === 'payment.paid' || event.type === 'order.delivered' ? 'good' : event.type === 'payment.failed' || event.type === 'payment.mismatch' ? 'critical' : 'neutral')}`} key={event.id}>
                      <i aria-hidden="true" />
                      <div>
                        <b>{entry.title}</b>
                        {entry.detail && <p>{entry.detail}</p>}
                        <small>
                          <Link className="panel-link" to={`/admin/orders/${event.orderId}`}>#{event.orderId}</Link>
                          {' · '}{event.customerName}
                          {event.actorName && event.source === 'admin' ? ` · by ${event.actorName}` : ''}
                        </small>
                      </div>
                      <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
                    </li>
                  )
                })}
              </ul>
            ) : <EmptyState icon={<Activity size={20} />} title="No events match these filters" />}
            <Pagination onPage={(page) => setFilters({ page })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
    </>
  )
}
