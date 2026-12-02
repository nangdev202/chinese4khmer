import { useState } from 'react'
import { AlertTriangle, ArrowRight, Boxes, LifeBuoy, PackageCheck, RotateCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState, StatCard } from '../../components/panel/PanelState'
import { BarList, RevenueChart } from '../../components/panel/RevenueChart'
import { BalanceSummary } from '../../components/panel/BalanceSummary'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAsync } from '../../hooks/useAsync'
import { formatAmount, timeAgo } from '../../utils/format'
import { methodName } from './adminLabels'

const RANGES = [7, 30, 90] as const

export function AdminDashboardPage() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const { data, loading, error, reload } = useAsync(() => adminApi.dashboard(days), String(days))
  const balances = useAsync(() => adminApi.balances(), 'admin-balances')
  const rangeRevenue = data?.series.reduce((sum, point) => sum + point.revenue, 0) ?? 0
  const rangeOrders = data?.series.reduce((sum, point) => sum + point.orders, 0) ?? 0
  const stockAlerts = (data?.inventory?.low ?? 0) + (data?.inventory?.out ?? 0)

  return (
    <>
      <PanelHeader
        actions={
          <button aria-label="Refresh" className="panel-button" disabled={loading} onClick={reload} type="button">
            <RotateCw size={14} aria-hidden="true" /> Refresh
          </button>
        }
        description="Sales, payments and what needs your attention."
        title="Dashboard"
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <>
            <BalanceSummary balances={balances.data} error={balances.error} loading={balances.loading} />
            <section className="panel-stats" aria-label="Key figures">
              <StatCard hint={`${formatAmount(data.revenue.last7Days)} last 7 days`} label="Revenue today" value={formatAmount(data.revenue.today)} />
              <StatCard hint={`${formatAmount(data.revenue.allTime)} all time`} label="Revenue, 30 days" value={formatAmount(data.revenue.last30Days)} />
              <StatCard hint={`${data.orders.paid} paid · ${data.orders.awaitingPayment} awaiting`} label="Orders today" value={data.orders.today} />
              <StatCard hint={`${data.customers.new30Days} new in 30 days`} label="Customers" value={data.customers.total} />
            </section>

            {(data.workload.pendingDeliveries > 0 || data.workload.openTickets > 0 || data.workload.paymentIssues > 0 || data.workload.failedAlerts > 0 || stockAlerts > 0) && (
              <section className="panel-attention" aria-label="Needs attention">
                {data.workload.pendingDeliveries > 0 && (
                  <Link to="/admin/fulfillment"><PackageCheck size={18} aria-hidden="true" /><span><b>{data.workload.pendingDeliveries}</b> paid item{data.workload.pendingDeliveries === 1 ? '' : 's'} to deliver</span><ArrowRight size={14} aria-hidden="true" /></Link>
                )}
                {stockAlerts > 0 && (
                  <Link to="/admin/inventory?level=attention"><Boxes size={18} aria-hidden="true" /><span>
                    {data.inventory!.out > 0 && <><b>{data.inventory!.out}</b> out of stock</>}
                    {data.inventory!.out > 0 && data.inventory!.low > 0 && ' · '}
                    {data.inventory!.low > 0 && <><b>{data.inventory!.low}</b> running low</>}
                  </span><ArrowRight size={14} aria-hidden="true" /></Link>
                )}
                {data.workload.openTickets > 0 && (
                  <Link to="/admin/support?status=Open"><LifeBuoy size={18} aria-hidden="true" /><span><b>{data.workload.openTickets}</b> open support ticket{data.workload.openTickets === 1 ? '' : 's'}</span><ArrowRight size={14} aria-hidden="true" /></Link>
                )}
                {data.workload.paymentIssues > 0 && (
                  <Link to="/admin/payments?status=Failed"><AlertTriangle size={18} aria-hidden="true" /><span><b>{data.workload.paymentIssues}</b> payment mismatch{data.workload.paymentIssues === 1 ? '' : 'es'} (30 days)</span><ArrowRight size={14} aria-hidden="true" /></Link>
                )}
                {data.workload.failedAlerts > 0 && (
                  <Link to="/admin/settings"><AlertTriangle size={18} aria-hidden="true" /><span><b>{data.workload.failedAlerts}</b> Telegram alert{data.workload.failedAlerts === 1 ? '' : 's'} failed</span><ArrowRight size={14} aria-hidden="true" /></Link>
                )}
              </section>
            )}

            <section className="panel-card">
              <div className="panel-card-head">
                <div>
                  <h2>Paid revenue per day</h2>
                  <p>{formatAmount(rangeRevenue)} from {rangeOrders} order{rangeOrders === 1 ? '' : 's'} placed in the last {days} days</p>
                </div>
                <div className="panel-segmented" role="group" aria-label="Date range">
                  {RANGES.map((range) => (
                    <button aria-pressed={days === range} key={range} onClick={() => setDays(range)} type="button">{range}d</button>
                  ))}
                </div>
              </div>
              <RevenueChart data={data.series} />
            </section>

            <div className="panel-grid-2">
              <section className="panel-card">
                <div className="panel-card-head"><h2>Revenue by payment method</h2></div>
                {data.paymentMethods.length ? (
                  <BarList rows={data.paymentMethods.map((row) => ({
                    key: row.method,
                    label: methodName(row.method),
                    value: row.revenue,
                    detail: `${row.orders} paid order${row.orders === 1 ? '' : 's'}`,
                  }))} />
                ) : <EmptyState title="No paid orders yet" />}
              </section>
              <section className="panel-card">
                <div className="panel-card-head"><h2>Top products</h2></div>
                {data.topProducts.length ? (
                  <BarList rows={data.topProducts.map((row) => ({
                    key: row.productId,
                    label: row.name,
                    value: row.revenue,
                    detail: `${row.sold} sold`,
                  }))} />
                ) : <EmptyState title="No sales yet" />}
              </section>
            </div>

            <section className="panel-card">
              <div className="panel-card-head">
                <h2>Recent orders</h2>
                <Link className="panel-link" to="/admin/orders">All orders <ArrowRight size={14} aria-hidden="true" /></Link>
              </div>
              {data.recentOrders.length ? (
                <div className="panel-table-wrap">
                  <table className="panel-table">
                    <thead><tr><th>Order</th><th>Customer</th><th>Method</th><th>Status</th><th className="num">Total</th><th>Placed</th></tr></thead>
                    <tbody>
                      {data.recentOrders.map((order) => (
                        <tr key={order.id}>
                          <td><Link className="panel-row-link" to={`/admin/orders/${order.id}`}>#{order.id}</Link></td>
                          <td><b>{order.name}</b><small>{order.email}</small></td>
                          <td>{methodName(order.paymentMethod)}</td>
                          <td><StatusBadge status={order.status} /></td>
                          <td className="num">{formatAmount(order.total)}</td>
                          <td>{timeAgo(order.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState title="No orders yet" />}
            </section>
          </>
        )}
      </PanelState>
    </>
  )
}
