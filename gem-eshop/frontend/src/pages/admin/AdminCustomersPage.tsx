import { ShieldCheck, Users } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { adminApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { ExportButton } from '../../components/panel/ExportButton'
import { NotesPanel } from '../../components/panel/NotesPanel'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState, StatCard } from '../../components/panel/PanelState'
import { SearchBox } from '../../components/panel/SearchBox'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import { formatAmount, formatDate, formatDateTime, timeAgo } from '../../utils/format'
import { methodName } from './adminLabels'

const FILTERS = ['q', 'role', 'status'] as const
const PAGE_SIZE = 20

export function AdminCustomersPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { q: filters.q, role: filters.role, status: filters.status, page: filters.page, pageSize: PAGE_SIZE }
  const { data, loading, error, reload } = useAsync(() => adminApi.users(query), JSON.stringify(query))

  return (
    <>
      <PanelHeader actions={<ExportButton kind="customers" query={query} />} description="Accounts, spending and access." title="Customers" />
      <div className="panel-toolbar">
        <SearchBox onChange={(q) => setFilters({ q })} placeholder="Search name, email or ID" value={filters.q} />
        <select aria-label="Role" className="panel-select" onChange={(event) => setFilters({ role: event.target.value })} value={filters.role}>
          <option value="">All roles</option>
          <option value="customer">Customers</option>
          <option value="admin">Administrators</option>
        </select>
        <select aria-label="Account status" className="panel-select" onChange={(event) => setFilters({ status: event.target.value })} value={filters.status}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <section className={`panel-card panel-card-flush${loading ? ' is-refreshing' : ''}`}>
            {data.items.length ? (
              <div className="panel-table-wrap">
                <table className="panel-table">
                  <thead><tr><th>Customer</th><th>Sign-in</th><th className="num">Orders</th><th className="num">Paid</th><th>Status</th><th>Joined</th></tr></thead>
                  <tbody>
                    {data.items.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <Link className="panel-row-link" to={`/admin/customers/${user.id}`}>{user.name}</Link>
                          <small>{user.email}{user.isAdmin ? ' · admin' : ''}</small>
                        </td>
                        <td>{[user.hasPassword && 'Email', user.telegramLinked && 'Telegram'].filter(Boolean).join(' + ') || '—'}</td>
                        <td className="num">{user.orderCount}</td>
                        <td className="num">{formatAmount(user.paidTotal)}</td>
                        <td><StatusBadge label={user.status === 'active' ? 'Active' : 'Suspended'} status={user.status} /></td>
                        <td>{formatDate(user.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={<Users size={20} />} title="No accounts match these filters" />}
            <Pagination onPage={(page) => setFilters({ page })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
    </>
  )
}

export function AdminCustomerDetailPage() {
  const { userId = '' } = useParams()
  const { customer: me } = useSession()
  const { data, loading, error, reload, setData } = useAsync(() => adminApi.user(userId), userId)
  const action = useAction()
  const user = data?.user
  const isMe = me?.id === userId

  async function change(changes: { isAdmin?: boolean; status?: 'active' | 'suspended' }, confirmText: string) {
    if (!window.confirm(confirmText)) return
    const updated = await action.run(() => adminApi.updateUser(userId, changes))
    if (updated) setData(updated)
  }

  return (
    <>
      <PanelHeader
        back={{ to: '/admin/customers', label: 'Customers' }}
        description={user?.email}
        title={user ? <>{user.name} {user.isAdmin && <StatusBadge label="Admin" status="admin" tone="info" />}</> : 'Customer'}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && user && (
          <div className="panel-detail">
            <div className="panel-detail-main">
              <section className="panel-stats panel-stats-3">
                <StatCard label="Orders" value={user.orderCount} />
                <StatCard label="Paid total" value={formatAmount(user.paidTotal)} />
                <StatCard label="Last order" value={timeAgo(user.lastOrderAt)} />
              </section>
              <section className="panel-card panel-card-flush">
                <div className="panel-card-head panel-card-head-padded">
                  <h2>Recent orders</h2>
                  <Link className="panel-link" to={`/admin/orders?q=${encodeURIComponent(user.email)}`}>Search all</Link>
                </div>
                {data.orders.length ? (
                  <div className="panel-table-wrap">
                    <table className="panel-table">
                      <thead><tr><th>Order</th><th>Method</th><th>Status</th><th className="num">Total</th><th>Placed</th></tr></thead>
                      <tbody>
                        {data.orders.map((order) => (
                          <tr key={order.id}>
                            <td><Link className="panel-row-link" to={`/admin/orders/${order.id}`}>#{order.id}</Link></td>
                            <td>{methodName(order.paymentMethod)}</td>
                            <td><StatusBadge status={order.status} /></td>
                            <td className="num">{formatAmount(order.total)}</td>
                            <td>{formatDateTime(order.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <EmptyState title="No orders yet" />}
              </section>
            </div>
            <aside className="panel-detail-side">
              <section className="panel-card">
                <h2>Account</h2>
                <dl className="panel-dl">
                  <dt>Status</dt><dd><StatusBadge label={user.status === 'active' ? 'Active' : 'Suspended'} status={user.status} /></dd>
                  <dt>Sign-in</dt><dd>{[user.hasPassword && 'Email & password', user.telegramLinked && 'Telegram'].filter(Boolean).join(', ') || '—'}</dd>
                  <dt>Joined</dt><dd>{formatDateTime(user.createdAt)}</dd>
                  <dt>Last sign-in</dt><dd>{formatDateTime(user.lastLoginAt)}</dd>
                </dl>
              </section>
              <section className="panel-card">
                <h2>Access</h2>
                {isMe ? (
                  <p className="panel-muted">This is your account. Another administrator must change your access.</p>
                ) : (
                  <div className="panel-stack">
                    <button
                      className="panel-button"
                      disabled={action.pending}
                      onClick={() => void change(
                        { isAdmin: !user.isAdmin },
                        user.isAdmin ? `Remove admin access from ${user.name}?` : `Give ${user.name} full admin access?`,
                      )}
                      type="button"
                    >
                      <ShieldCheck size={14} aria-hidden="true" /> {user.isAdmin ? 'Remove admin access' : 'Make administrator'}
                    </button>
                    <button
                      className={`panel-button${user.status === 'active' ? ' panel-button-danger' : ''}`}
                      disabled={action.pending}
                      onClick={() => void change(
                        { status: user.status === 'active' ? 'suspended' : 'active' },
                        user.status === 'active'
                          ? `Suspend ${user.name}? They will be signed out and cannot order or sign in.`
                          : `Reactivate ${user.name}?`,
                      )}
                      type="button"
                    >
                      {user.status === 'active' ? 'Suspend account' : 'Reactivate account'}
                    </button>
                  </div>
                )}
                {action.error && <p className="form-error" role="alert">{action.error}</p>}
              </section>
              <NotesPanel entityId={user.id} entityType="user" />
            </aside>
          </div>
        )}
      </PanelState>
    </>
  )
}
