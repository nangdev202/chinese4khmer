import { CreditCard } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { ExportButton } from '../../components/panel/ExportButton'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { SearchBox } from '../../components/panel/SearchBox'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import { formatAmount, formatDateTime } from '../../utils/format'

const FILTERS = ['status', 'provider', 'q'] as const

/** Every payment attempt across providers (one per QR, Stripe session or Telegram invoice). */
export function AdminPaymentsPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { status: filters.status, provider: filters.provider, q: filters.q, page: filters.page, pageSize: 25 }
  const { data, loading, error, reload } = useAsync(() => adminApi.payments(query), JSON.stringify(query))

  return (
    <>
      <PanelHeader actions={<ExportButton kind="payments" query={query} />} description="Each QR, card checkout and Telegram invoice is one attempt. The first confirmed attempt pays the order." title="Payments" />
      <div className="panel-toolbar">
        <SearchBox onChange={(q) => setFilters({ q })} placeholder="Order #, email, transaction or payer account" value={filters.q} />
        <select aria-label="Status" className="panel-select" onChange={(event) => setFilters({ status: event.target.value })} value={filters.status}>
          <option value="">All statuses</option>
          {['Pending', 'Paid', 'Failed', 'Expired'].map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
        <select aria-label="Provider" className="panel-select" onChange={(event) => setFilters({ provider: event.target.value })} value={filters.provider}>
          <option value="">All providers</option>
          <option value="Bakong">Bakong KHQR</option>
          <option value="Stripe">Stripe</option>
          <option value="Telegram">Telegram</option>
        </select>
      </div>
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <section className={`panel-card panel-card-flush${loading ? ' is-refreshing' : ''}`}>
            {data.items.length ? (
              <div className="panel-table-wrap">
                <table className="panel-table">
                  <thead><tr><th>Order</th><th>Provider</th><th className="num">Amount</th><th>Status</th><th>Transaction</th><th>Created</th></tr></thead>
                  <tbody>
                    {data.items.map((payment) => (
                      <tr key={payment.id}>
                        <td>
                          <Link className="panel-row-link" to={`/admin/orders/${payment.orderId}`}>#{payment.orderId}</Link>
                          <small>{payment.customerEmail}</small>
                        </td>
                        <td>{payment.provider}</td>
                        <td className="num">{formatAmount(payment.amount, payment.currency)}</td>
                        <td>
                          <StatusBadge status={payment.status} />
                          {payment.failureReason && <small className="panel-error-text">{payment.failureReason}</small>}
                        </td>
                        <td className="panel-mono">
                          {payment.providerTxnId ?? payment.providerRef ?? '—'}
                          {payment.fromAccountId && <small>from {payment.fromAccountId}</small>}
                        </td>
                        <td>{formatDateTime(payment.createdAt)}{payment.paidAt && <small>paid {formatDateTime(payment.paidAt)}</small>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={<CreditCard size={20} />} title="No payment attempts match these filters" />}
            <Pagination onPage={(page) => setFilters({ page })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
    </>
  )
}
