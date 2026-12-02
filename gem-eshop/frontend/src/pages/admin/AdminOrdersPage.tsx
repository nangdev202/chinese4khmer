import { ShoppingCart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { ExportButton } from '../../components/panel/ExportButton'
import { Pagination } from '../../components/panel/Pagination'
import { SearchBox } from '../../components/panel/SearchBox'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import { formatAmount, formatDateTime } from '../../utils/format'
import { ORDER_STATUSES, methodName } from './adminLabels'

const FILTERS = ['status', 'method', 'q', 'from', 'to'] as const
const PAGE_SIZE = 20

export function AdminOrdersPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { status: filters.status, method: filters.method, q: filters.q, from: filters.from, to: filters.to, page: filters.page, pageSize: PAGE_SIZE }
  const { data, loading, error, reload } = useAsync(() => adminApi.orders(query), JSON.stringify(query))

  return (
    <>
      <PanelHeader actions={<ExportButton kind="orders" query={query} />} description="Every order, its payment and delivery." title="Orders" />
      <div className="panel-toolbar">
        <SearchBox onChange={(q) => setFilters({ q })} placeholder="Search order #, name or email" value={filters.q} />
        <select aria-label="Status" className="panel-select" onChange={(event) => setFilters({ status: event.target.value })} value={filters.status}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
        <select aria-label="Payment method" className="panel-select" onChange={(event) => setFilters({ method: event.target.value })} value={filters.method}>
          <option value="">All methods</option>
          <option value="khqr">KHQR</option>
          <option value="card">Card</option>
          <option value="telegram">Telegram</option>
        </select>
        <label className="panel-date">
          <span>From</span>
          <input max={filters.to || undefined} onChange={(event) => setFilters({ from: event.target.value })} type="date" value={filters.from} />
        </label>
        <label className="panel-date">
          <span>To</span>
          <input min={filters.from || undefined} onChange={(event) => setFilters({ to: event.target.value })} type="date" value={filters.to} />
        </label>
      </div>
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <section className={`panel-card panel-card-flush${loading ? ' is-refreshing' : ''}`}>
            {data.items.length ? (
              <div className="panel-table-wrap">
                <table className="panel-table">
                  <thead>
                    <tr><th>Order</th><th>Customer</th><th>Items</th><th>Method</th><th>Status</th><th className="num">Total</th><th>Placed</th></tr>
                  </thead>
                  <tbody>
                    {data.items.map((order) => (
                      <tr key={order.id}>
                        <td><Link className="panel-row-link" to={`/admin/orders/${order.id}`}>#{order.id}</Link></td>
                        <td><b>{order.name}</b><small>{order.email}</small></td>
                        <td>{order.itemCount}</td>
                        <td>{methodName(order.paymentMethod)}</td>
                        <td><StatusBadge status={order.status} /></td>
                        <td className="num">{formatAmount(order.total)}</td>
                        <td>{formatDateTime(order.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon={<ShoppingCart size={20} />} title="No orders match these filters" />
            )}
            <Pagination onPage={(page) => setFilters({ page })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
    </>
  )
}
