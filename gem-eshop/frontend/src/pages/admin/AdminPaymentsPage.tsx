import { CircleDollarSign, CreditCard, Gauge, Hourglass, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { ExportButton } from '../../components/panel/ExportButton'
import { MethodBadge } from '../../components/panel/MethodBadge'
import { SummaryTiles } from '../../components/panel/SummaryTiles'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { FilterBar } from '../../components/panel/FilterBar'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { SortHeader } from '../../components/panel/SortHeader'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import { formatAmount, formatDateTime } from '../../utils/format'

const FILTERS = ['status', 'provider', 'q', 'sort', 'pageSize'] as const

/** Every payment attempt across providers (one per QR, Stripe session or Telegram invoice). */
export function AdminPaymentsPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { status: filters.status, provider: filters.provider, q: filters.q, sort: filters.sort, page: filters.page, pageSize: Number(filters.pageSize) || 25 }
  const sortProps = { sort: filters.sort, onSort: (sort: string) => setFilters({ sort }) }
  const { data, loading, error, reload } = useAsync(() => adminApi.payments(query), JSON.stringify(query))
  const balances = useAsync(() => adminApi.balances(), 'admin-balances')
  const summary = data?.summary
  const stripe = balances.data?.providers.stripe
  const stripeHint = stripe?.status === 'available' && stripe.currencies.length
    ? `Stripe: ${stripe.currencies.map((entry) => formatAmount(entry.available, entry.currency)).join(' · ')} available`
    : 'Paid sales less refunds'

  return (
    <>
      <PanelHeader
        actions={<><RefreshButton loading={loading} onRefresh={() => { reload(); balances.reload() }} /><ExportButton kind="payments" query={query} /></>}
        description="Each QR, card checkout and Telegram invoice is one attempt. The first confirmed attempt pays the order."
        title="Payments"
      />
      {summary && (
        <SummaryTiles
          label="Payment overview"
          tiles={[
            { key: 'balance', label: 'Net sales balance', value: balances.data ? formatAmount(balances.data.sales.amount) : '—', hint: stripeHint, icon: <Wallet size={18} />, tone: 'green' },
            { key: 'confirmed', label: 'Confirmed · 30 days', value: formatAmount(summary.confirmed30d), hint: `${summary.paid.toLocaleString('en-US')} paid attempts all time`, icon: <CircleDollarSign size={18} />, tone: 'blue', onClick: () => setFilters({ status: filters.status === 'Paid' ? '' : 'Paid' }), active: filters.status === 'Paid' },
            { key: 'rate', label: 'Success rate', value: summary.successRate === null ? '—' : `${Math.round(summary.successRate * 100)}%`, hint: `${summary.failed} failed · ${summary.expired} expired`, icon: <Gauge size={18} />, tone: 'violet', onClick: () => setFilters({ status: filters.status === 'Failed' ? '' : 'Failed' }), active: filters.status === 'Failed' },
            { key: 'pending', label: 'Pending now', value: summary.pending.toLocaleString('en-US'), hint: 'Waiting for the customer to pay', icon: <Hourglass size={18} />, tone: 'amber', onClick: () => setFilters({ status: filters.status === 'Pending' ? '' : 'Pending' }), active: filters.status === 'Pending' },
          ]}
        />
      )}
      <FilterBar
        noun="payment attempt"
        onChange={setFilters}
        search={{ placeholder: 'Order #, email, transaction or payer account' }}
        selects={[
          { key: 'status', label: 'Status', allLabel: 'Any', options: ['Pending', 'Paid', 'Failed', 'Expired'].map((status) => ({ value: status, label: status })) },
          { key: 'provider', label: 'Provider', allLabel: 'Any', options: [{ value: 'Bakong', label: 'Bakong KHQR' }, { value: 'Stripe', label: 'Stripe' }, { value: 'Telegram', label: 'Telegram' }] },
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
                      <SortHeader field="orderId" label="Order" {...sortProps} />
                      <th>Provider</th>
                      <SortHeader field="amount" label="Amount" numeric {...sortProps} />
                      <SortHeader field="status" first="asc" label="Status" {...sortProps} />
                      <th>Transaction</th>
                      <SortHeader field="createdAt" label="Created" {...sortProps} />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((payment) => (
                      <tr key={payment.id}>
                        <td>
                          <Link className="panel-row-link" to={`/admin/orders/${payment.orderId}`}>#{payment.orderId}</Link>
                          <small>{payment.customerEmail}</small>
                        </td>
                        <td><MethodBadge label={payment.provider} method={payment.provider} /></td>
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
            <Pagination onPage={(page) => setFilters({ page })} onPageSize={(pageSize) => setFilters({ pageSize })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
    </>
  )
}
