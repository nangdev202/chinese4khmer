import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, BellOff, Boxes, CheckCircle2, CircleDollarSign,
  ExternalLink, LifeBuoy, Minus, PackageCheck, Receipt, ShoppingCart, UsersRound, Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { CustomerCell } from '../../components/panel/CustomerCell'
import { MethodBadge } from '../../components/panel/MethodBadge'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { BarList, RevenueChart } from '../../components/panel/RevenueChart'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAsync } from '../../hooks/useAsync'
import type { BalanceOverview, DashboardStats } from '../../types/admin'
import { formatAmount, timeAgo } from '../../utils/format'
import { methodName } from './adminLabels'

const RANGES = [7, 30, 90] as const

/** Percentage change, or null when there is nothing to compare against. */
function change(now: number, before: number) {
  if (!before) return now ? null : 0
  return ((now - before) / before) * 100
}

function Trend({ now, before, days }: { now: number; before: number; days: number }) {
  const pct = change(now, before)
  if (pct === null) return <span className="dash-trend is-new">New vs prior {days}d</span>
  const rounded = Math.round(pct)
  const tone = rounded > 0 ? 'is-up' : rounded < 0 ? 'is-down' : 'is-flat'
  const Icon = rounded > 0 ? ArrowUpRight : rounded < 0 ? ArrowDownRight : Minus
  return (
    <span className={`dash-trend ${tone}`} title={`Previous ${days} days: ${before.toLocaleString('en-US', { maximumFractionDigits: 2 })}`}>
      <Icon size={13} aria-hidden="true" /> {Math.abs(rounded)}% <small>vs prior {days}d</small>
    </span>
  )
}

function Kpi({ icon, tone, label, value, foot }: { icon: ReactNode; tone: string; label: string; value: ReactNode; foot: ReactNode }) {
  return (
    <article className="dash-kpi">
      <div className="dash-kpi-head">
        <span className={`dash-kpi-icon tone-${tone}`} aria-hidden="true">{icon}</span>
        <span className="dash-kpi-label">{label}</span>
      </div>
      <strong className="dash-kpi-value">{value}</strong>
      <div className="dash-kpi-foot">{foot}</div>
    </article>
  )
}

type Task = { key: string; to: string; icon: ReactNode; tone: 'warn' | 'danger' | 'info'; title: ReactNode; hint: string }

function tasksFor(data: DashboardStats): Task[] {
  const tasks: Task[] = []
  const { workload, inventory } = data
  const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`
  if (workload.pendingDeliveries) tasks.push({ key: 'deliver', to: '/admin/fulfillment', icon: <PackageCheck size={16} />, tone: 'warn', title: plural(workload.pendingDeliveries, 'item') + ' to deliver', hint: 'Paid and waiting for the customer' })
  if (inventory?.out) tasks.push({ key: 'out', to: '/admin/inventory?level=out', icon: <Boxes size={16} />, tone: 'danger', title: plural(inventory.out, 'product') + ' out of stock', hint: 'Hidden from checkout until restocked' })
  if (inventory?.low) tasks.push({ key: 'low', to: '/admin/inventory?level=low', icon: <Boxes size={16} />, tone: 'warn', title: plural(inventory.low, 'product') + ' running low', hint: 'At or below the low-stock threshold' })
  if (workload.openTickets) tasks.push({ key: 'tickets', to: '/admin/support?status=Open', icon: <LifeBuoy size={16} />, tone: 'info', title: plural(workload.openTickets, 'open ticket'), hint: 'Customers waiting for a reply' })
  if (workload.paymentIssues) tasks.push({ key: 'mismatch', to: '/admin/payments?status=Failed', icon: <AlertTriangle size={16} />, tone: 'danger', title: plural(workload.paymentIssues, 'payment mismatch', 'payment mismatches'), hint: 'Amount or currency did not match (30 days)' })
  if (workload.failedAlerts) tasks.push({ key: 'alerts', to: '/admin/settings', icon: <BellOff size={16} />, tone: 'warn', title: plural(workload.failedAlerts, 'Telegram alert') + ' failed', hint: 'Check the alert outbox' })
  return tasks
}

function StatusSplit({ orders }: { orders: DashboardStats['orders'] }) {
  const parts = [
    { key: 'paid', label: 'Paid', value: orders.paid, to: '/admin/orders?status=Paid' },
    { key: 'awaiting', label: 'Awaiting payment', value: orders.awaitingPayment, to: '/admin/orders?status=Awaiting%20payment' },
    { key: 'failed', label: 'Failed', value: orders.failed, to: '/admin/orders?status=Failed' },
  ]
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  return (
    <div className="dash-split">
      <div className="dash-split-bar" role="img" aria-label={parts.map((part) => `${part.label} ${part.value}`).join(', ')}>
        {parts.map((part) => part.value > 0 && (
          <i className={`is-${part.key}`} key={part.key} style={{ flexGrow: part.value }} />
        ))}
        {!total && <i className="is-empty" />}
      </div>
      <ul>
        {parts.map((part) => (
          <li key={part.key}>
            <Link to={part.to}>
              <span className={`dash-dot is-${part.key}`} aria-hidden="true" />
              {part.label}
              <b>{part.value.toLocaleString('en-US')}</b>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Balances({ balances, loading, error }: { balances?: BalanceOverview; loading: boolean; error?: string }) {
  if (loading && !balances) return <p className="panel-muted">Loading balances…</p>
  if (error && !balances) return <p className="form-error" role="alert">{error}</p>
  if (!balances) return null
  const stripe = balances.providers.stripe
  return (
    <>
      <div className="dash-balance-hero">
        <span>Net sales balance</span>
        <strong>{formatAmount(balances.sales.amount, balances.sales.currency)}</strong>
        <small>Paid sales less refunds, excluding wallet top-ups</small>
      </div>
      <ul className="dash-balance-list">
        <li>
          <span>Stripe</span>
          {stripe.status === 'available' && stripe.currencies.length
            ? <b>{stripe.currencies.map((entry) => formatAmount(entry.available, entry.currency)).join(' · ')}</b>
            : <small>{stripe.status === 'unconfigured' ? 'Not configured' : stripe.status === 'available' ? 'No balance reported' : 'Unavailable'}</small>}
        </li>
        <li><span>Bakong KHQR</span><small>Check in the Bakong app</small></li>
        <li><span>Telegram</span><small>Check in @BotFather</small></li>
      </ul>
    </>
  )
}

export function AdminDashboardPage() {
  const { customer } = useSession()
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const [today] = useState(() => new Date())
  const { data, loading, error, reload } = useAsync(() => adminApi.dashboard(days), String(days))
  const balances = useAsync(() => adminApi.balances(), 'admin-balances')

  const hour = today.getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const firstName = customer?.name?.split(/\s+/)[0]
  const period = data?.period
  const rangeRevenue = period?.revenue ?? data?.series.reduce((sum, point) => sum + point.revenue, 0) ?? 0
  const rangeOrders = period?.orders ?? data?.series.reduce((sum, point) => sum + point.orders, 0) ?? 0
  const paidOrders = period?.paidOrders ?? 0
  const average = paidOrders ? rangeRevenue / paidOrders : 0
  const previousAverage = period?.previousPaidOrders ? period.previousRevenue / period.previousPaidOrders : 0
  const tasks = data ? tasksFor(data) : []

  function refresh() {
    reload()
    balances.reload()
  }

  return (
    <div className="dash">
      <PanelHeader
        actions={
          <>
            <div className="panel-segmented" role="group" aria-label="Date range">
              {RANGES.map((range) => (
                <button aria-pressed={days === range} key={range} onClick={() => setDays(range)} type="button">{range}d</button>
              ))}
            </div>
            <RefreshButton autoKey="dashboard" loading={loading} onRefresh={refresh} />
            <a className="panel-button" href="/" rel="noreferrer" target="_blank"><ExternalLink size={14} aria-hidden="true" /> View store</a>
          </>
        }
        description={`${today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} · here is how the store is doing over the last ${days} days.`}
        title={`${greeting}${firstName ? `, ${firstName}` : ''}`}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <>
            <section className="dash-kpis" aria-label="Key figures">
              <Kpi
                foot={period ? <Trend before={period.previousRevenue} days={days} now={period.revenue} /> : null}
                icon={<CircleDollarSign size={18} />}
                label={`Revenue · ${days}d`}
                tone="green"
                value={formatAmount(rangeRevenue)}
              />
              <Kpi
                foot={period ? <Trend before={period.previousPaidOrders} days={days} now={paidOrders} /> : null}
                icon={<ShoppingCart size={18} />}
                label={`Paid orders · ${days}d`}
                tone="blue"
                value={paidOrders.toLocaleString('en-US')}
              />
              <Kpi
                foot={period ? <Trend before={previousAverage} days={days} now={average} /> : null}
                icon={<Receipt size={18} />}
                label="Average order"
                tone="amber"
                value={formatAmount(average)}
              />
              <Kpi
                foot={period ? <Trend before={period.previousNewCustomers} days={days} now={period.newCustomers} /> : null}
                icon={<UsersRound size={18} />}
                label="Customers"
                tone="violet"
                value={<>{data.customers.total.toLocaleString('en-US')}<small> +{period?.newCustomers ?? data.customers.new30Days} new</small></>}
              />
            </section>

            <div className="dash-grid">
              <section className="panel-card dash-chart">
                <div className="panel-card-head">
                  <div>
                    <h2>Paid revenue per day</h2>
                    <p>{rangeOrders.toLocaleString('en-US')} order{rangeOrders === 1 ? '' : 's'} placed in the last {days} days</p>
                  </div>
                  <dl className="dash-chart-facts">
                    <div><dt>Today</dt><dd>{formatAmount(data.revenue.today)}</dd></div>
                    <div><dt>All time</dt><dd>{formatAmount(data.revenue.allTime)}</dd></div>
                  </dl>
                </div>
                <RevenueChart data={data.series} />
              </section>

              <aside className="dash-side">
                <section className="panel-card dash-tasks">
                  <div className="panel-card-head">
                    <h2>Action center</h2>
                    {tasks.length > 0 && <span className="dash-count">{tasks.length}</span>}
                  </div>
                  {tasks.length ? (
                    <ul>
                      {tasks.map((task) => (
                        <li key={task.key}>
                          <Link to={task.to}>
                            <span className={`dash-task-icon tone-${task.tone}`} aria-hidden="true">{task.icon}</span>
                            <span className="dash-task-text"><b>{task.title}</b><small>{task.hint}</small></span>
                            <ArrowRight size={14} aria-hidden="true" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="dash-clear">
                      <CheckCircle2 size={22} aria-hidden="true" />
                      <b>All caught up</b>
                      <small>No deliveries, tickets or stock problems waiting.</small>
                    </div>
                  )}
                </section>
                <section className="panel-card">
                  <div className="panel-card-head">
                    <h2>Orders by status</h2>
                    <span className="panel-muted">{data.orders.today} today</span>
                  </div>
                  <StatusSplit orders={data.orders} />
                </section>
              </aside>
            </div>

            <div className="dash-row-3">
              <section className="panel-card">
                <div className="panel-card-head"><h2>Revenue by method</h2></div>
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
                <div className="panel-card-head">
                  <h2>Top products</h2>
                  <Link className="panel-link" to="/admin/products?sort=sold:desc">All <ArrowRight size={14} aria-hidden="true" /></Link>
                </div>
                {data.topProducts.length ? (
                  <ol className="dash-top">
                    {data.topProducts.map((row, index) => (
                      <li key={row.productId}>
                        <span className="dash-rank">{index + 1}</span>
                        <span className="dash-top-name"><b>{row.name}</b><small>{row.sold} sold</small></span>
                        <b className="dash-top-value">{formatAmount(row.revenue)}</b>
                      </li>
                    ))}
                  </ol>
                ) : <EmptyState title="No sales yet" />}
              </section>
              <section className="panel-card dash-balances">
                <div className="panel-card-head"><h2><Wallet size={16} aria-hidden="true" /> Balances</h2></div>
                <Balances balances={balances.data} error={balances.error} loading={balances.loading} />
              </section>
            </div>

            <section className="panel-card panel-card-flush">
              <div className="panel-card-head panel-card-head-padded">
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
                          <td><CustomerCell name={order.name} sub={order.email} /></td>
                          <td><MethodBadge method={order.paymentMethod} /></td>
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
    </div>
  )
}
