import { CircleCheck, CircleX, Hourglass, ShoppingCart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { CustomerCell } from '../../components/panel/CustomerCell'
import { ExportButton } from '../../components/panel/ExportButton'
import { MethodBadge } from '../../components/panel/MethodBadge'
import { SummaryTiles } from '../../components/panel/SummaryTiles'
import { Pagination } from '../../components/panel/Pagination'
import { FilterBar } from '../../components/panel/FilterBar'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { SortHeader } from '../../components/panel/SortHeader'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import { formatAmount, formatDateTime, timeAgo } from '../../utils/format'
import { ORDER_STATUSES } from './adminLabels'

const FILTERS = ['status', 'method', 'q', 'from', 'to', 'sort', 'pageSize'] as const
const PAGE_SIZE = 25

export function AdminOrdersPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = {
    status: filters.status, method: filters.method, q: filters.q, from: filters.from, to: filters.to,
    sort: filters.sort, page: filters.page, pageSize: Number(filters.pageSize) || PAGE_SIZE,
  }
  const { data, loading, error, reload } = useAsync(() => adminApi.orders(query), JSON.stringify(query))
  const sortProps = { sort: filters.sort, onSort: (sort: string) => setFilters({ sort }) }
  const summary = data?.summary
  const byStatus = (status: string) => ({ onClick: () => setFilters({ status: filters.status === status ? '' : status }), active: filters.status === status })

  return (
    <>
      <PanelHeader
        actions={<><RefreshButton autoKey="orders" loading={loading} onRefresh={reload} /><ExportButton kind="orders" query={query} /></>}
        description="Every order, its payment and delivery."
        title="Orders"
      />
      {summary && (
        <SummaryTiles
          label="Orders by status"
          tiles={[
            { key: 'all', label: 'All orders', value: summary.total.toLocaleString('en-US'), hint: `${summary.today} placed today`, icon: <ShoppingCart size={18} />, tone: 'blue', onClick: () => setFilters({ status: '' }), active: !filters.status },
            { key: 'awaiting', label: 'Awaiting payment', value: summary.awaiting.toLocaleString('en-US'), hint: 'Not paid yet', icon: <Hourglass size={18} />, tone: 'amber', ...byStatus('Awaiting payment') },
            { key: 'paid', label: 'Paid', value: summary.paid.toLocaleString('en-US'), hint: `${formatAmount(summary.paidValue)} in sales`, icon: <CircleCheck size={18} />, tone: 'green', ...byStatus('Paid') },
            { key: 'failed', label: 'Failed', value: summary.failed.toLocaleString('en-US'), hint: 'Payment failed or cancelled', icon: <CircleX size={18} />, tone: 'red', ...byStatus('Failed') },
          ]}
        />
      )}
      <FilterBar
        dateRange={{ from: 'from', to: 'to', label: 'Placed' }}
        noun="order"
        onChange={setFilters}
        search={{ placeholder: 'Search order #, name or email' }}
        selects={[
          { key: 'status', label: 'Status', allLabel: 'Any', options: ORDER_STATUSES.map((status) => ({ value: status, label: status })) },
          { key: 'method', label: 'Payment', allLabel: 'Any', options: [
            { value: 'khqr', label: 'KHQR' }, { value: 'card', label: 'Card' }, { value: 'telegram', label: 'Telegram' }, { value: 'wallet', label: 'Wallet' },
          ] },
        ]}
        total={data?.total}
        values={filters}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <section className={`panel-card panel-card-flush${loading ? ' is-refreshing' : ''}`}>
            {data.items.length ? (
              <div className="panel-table-wrap">
                <table className="panel-table">
                  <thead>
                    <tr>
                      <SortHeader field="id" label="Order" {...sortProps} />
                      <SortHeader field="name" first="asc" label="Customer" {...sortProps} />
                      <th className="num">Items</th><th>Method</th>
                      <SortHeader field="status" first="asc" label="Status" {...sortProps} />
                      <SortHeader field="total" label="Total" numeric {...sortProps} />
                      <SortHeader field="createdAt" label="Placed" {...sortProps} />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((order) => (
                      <tr key={order.id}>
                        <td><Link className="panel-row-link" to={`/admin/orders/${order.id}`}>#{order.id}</Link></td>
                        <td><CustomerCell name={order.name} sub={order.email} /></td>
                        <td className="num">{order.itemCount}</td>
                        <td><MethodBadge method={order.paymentMethod} /></td>
                        <td><StatusBadge status={order.status} /></td>
                        <td className="num">{formatAmount(order.total)}</td>
                        <td>{timeAgo(order.createdAt)}<small>{formatDateTime(order.createdAt)}</small></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon={<ShoppingCart size={20} />} title="No orders match these filters" />
            )}
            <Pagination onPage={(page) => setFilters({ page })} onPageSize={(pageSize) => setFilters({ pageSize })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
    </>
  )
}
