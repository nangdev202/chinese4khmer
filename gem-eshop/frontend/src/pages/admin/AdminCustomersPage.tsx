import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Ban, Mail, Send, ShieldCheck, ShoppingBag, Users, Wallet } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { adminApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { CustomerCell } from '../../components/panel/CustomerCell'
import { ExportButton } from '../../components/panel/ExportButton'
import { SummaryTiles } from '../../components/panel/SummaryTiles'
import { NotesPanel } from '../../components/panel/NotesPanel'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState, StatCard } from '../../components/panel/PanelState'
import { FilterBar } from '../../components/panel/FilterBar'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { SortHeader } from '../../components/panel/SortHeader'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import { formatAmount, formatDate, formatDateTime, timeAgo } from '../../utils/format'
import { isWholeCents } from '../../utils/formatPrice'
import { methodName } from './adminLabels'

const FILTERS = ['q', 'role', 'status', 'sort', 'pageSize'] as const
const PAGE_SIZE = 20

export function AdminCustomersPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { q: filters.q, role: filters.role, status: filters.status, sort: filters.sort, page: filters.page, pageSize: Number(filters.pageSize) || PAGE_SIZE }
  const sortProps = { sort: filters.sort, onSort: (sort: string) => setFilters({ sort }) }
  const { data, loading, error, reload } = useAsync(() => adminApi.users(query), JSON.stringify(query))
  const summary = data?.summary
  const onlyAll = !filters.role && !filters.status

  return (
    <>
      <PanelHeader
        actions={<><RefreshButton loading={loading} onRefresh={reload} /><ExportButton kind="customers" query={query} /></>}
        description="Accounts, spending and access."
        title="Customers"
      />
      {summary && (
        <SummaryTiles
          label="Accounts"
          tiles={[
            { key: 'all', label: 'All accounts', value: summary.total.toLocaleString('en-US'), hint: `+${summary.new30Days} in the last 30 days`, icon: <Users size={18} />, tone: 'blue', onClick: () => setFilters({ role: '', status: '' }), active: onlyAll },
            { key: 'buyers', label: 'Paying customers', value: summary.buyers.toLocaleString('en-US'), hint: summary.total ? `${Math.round((summary.buyers / summary.total) * 100)}% of accounts` : 'No accounts yet', icon: <ShoppingBag size={18} />, tone: 'green' },
            { key: 'admins', label: 'Administrators', value: summary.admins.toLocaleString('en-US'), hint: 'Can open this panel', icon: <ShieldCheck size={18} />, tone: 'violet', onClick: () => setFilters({ role: filters.role === 'admin' ? '' : 'admin', status: '' }), active: filters.role === 'admin' },
            { key: 'suspended', label: 'Suspended', value: summary.suspended.toLocaleString('en-US'), hint: 'Blocked from signing in', icon: <Ban size={18} />, tone: 'red', alert: summary.suspended > 0, onClick: () => setFilters({ status: filters.status === 'suspended' ? '' : 'suspended', role: '' }), active: filters.status === 'suspended' },
          ]}
        />
      )}
      <FilterBar
        noun="account"
        onChange={setFilters}
        search={{ placeholder: 'Search name, email or ID' }}
        selects={[
          { key: 'role', label: 'Role', allLabel: 'Any', options: [{ value: 'customer', label: 'Customers' }, { value: 'admin', label: 'Administrators' }] },
          { key: 'status', label: 'Status', allLabel: 'Any', options: [{ value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }] },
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
                      <SortHeader field="name" first="asc" label="Customer" {...sortProps} />
                      <th>Sign-in</th>
                      <SortHeader field="orderCount" label="Orders" numeric {...sortProps} />
                      <SortHeader field="paidTotal" label="Paid" numeric {...sortProps} />
                      <th>Status</th>
                      <SortHeader field="createdAt" label="Joined" {...sortProps} />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <CustomerCell
                            badge={user.isAdmin ? <span className="role-tag">Admin</span> : undefined}
                            name={user.name}
                            sub={user.email}
                            title={<Link className="panel-row-link" to={`/admin/customers/${user.id}`}>{user.name}</Link>}
                          />
                        </td>
                        <td>
                          <span className="signin-tags">
                            {user.hasPassword && <span title="Email and password"><Mail size={13} aria-hidden="true" /> Email</span>}
                            {user.telegramLinked && <span title="Telegram login"><Send size={13} aria-hidden="true" /> Telegram</span>}
                            {!user.hasPassword && !user.telegramLinked && '—'}
                          </span>
                        </td>
                        <td className="num">{user.orderCount}</td>
                        <td className="num">{formatAmount(user.paidTotal)}</td>
                        <td><StatusBadge label={user.status === 'active' ? 'Active' : 'Suspended'} status={user.status} /></td>
                        <td>{formatDate(user.createdAt)}{user.lastLoginAt && <small>seen {timeAgo(user.lastLoginAt)}</small>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={<Users size={20} />} title="No accounts match these filters" />}
            <Pagination onPage={(page) => setFilters({ page })} onPageSize={(pageSize) => setFilters({ pageSize })} page={data.page} pageSize={data.pageSize} total={data.total} />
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
  const [walletAmount, setWalletAmount] = useState('')
  const [walletDescription, setWalletDescription] = useState('')
  const walletRequestId = useRef<string | null>(null)
  const user = data?.user
  const isMe = me?.id === userId

  async function change(changes: { isAdmin?: boolean; status?: 'active' | 'suspended' }, confirmText: string) {
    if (!window.confirm(confirmText)) return
    const updated = await action.run(() => adminApi.updateUser(userId, changes))
    if (updated) setData(updated)
  }

  async function adjustWallet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(walletAmount)
    if (amount === 0 || !isWholeCents(amount)) {
      action.setError('Enter a non-zero adjustment in whole cents.')
      return
    }
    if (!window.confirm(`${amount > 0 ? 'Add' : 'Deduct'} ${formatAmount(Math.abs(amount))} ${amount > 0 ? 'to' : 'from'} ${user?.name}'s wallet?`)) return
    const requestId = walletRequestId.current ?? crypto.randomUUID()
    walletRequestId.current = requestId
    const updated = await action.run(() => adminApi.adjustWallet(userId, {
      amount,
      description: walletDescription.trim(),
      requestId,
    }))
    if (updated) {
      setData(updated)
      setWalletAmount('')
      setWalletDescription('')
      walletRequestId.current = null
    }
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
              <section className="panel-stats panel-stats-4">
                <StatCard label="Orders" value={user.orderCount} />
                <StatCard label="Paid total" value={formatAmount(user.paidTotal)} />
                <StatCard label="Wallet balance" value={formatAmount(data.wallet.balance)} />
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
                            <td>{order.orderType === 'wallet_topup' ? 'Wallet top-up' : methodName(order.paymentMethod)}</td>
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
                <h2><Wallet size={16} aria-hidden="true" /> Wallet</h2>
                <p className="wallet-admin-balance">{formatAmount(data.wallet.balance)}</p>
                <form className="admin-wallet-adjustment" onSubmit={(event) => void adjustWallet(event)}>
                  <label className="form-field">
                    <span>Adjustment (USD; negative to deduct)</span>
                    <input
                      className="panel-input"
                      onChange={(event) => {
                        walletRequestId.current = null
                        setWalletAmount(event.target.value)
                      }}
                      required
                      step="0.01"
                      type="number"
                      value={walletAmount}
                    />
                  </label>
                  <label className="form-field">
                    <span>Reason</span>
                    <input
                      className="panel-input"
                      maxLength={255}
                      onChange={(event) => {
                        walletRequestId.current = null
                        setWalletDescription(event.target.value)
                      }}
                      required
                      value={walletDescription}
                    />
                  </label>
                  <button className="panel-button panel-button-primary" disabled={action.pending} type="submit">
                    Apply adjustment
                  </button>
                </form>
                {action.error && <p className="form-error" role="alert">{action.error}</p>}
                {data.wallet.entries.length ? (
                  <ul className="wallet-admin-ledger">
                    {data.wallet.entries.slice(0, 5).map((entry) => (
                      <li key={entry.id}>
                        <span>{entry.description}</span>
                        <b className={entry.amount < 0 ? 'wallet-entry-negative' : 'wallet-entry-positive'}>
                          {entry.amount < 0 ? '−' : '+'}{formatAmount(Math.abs(entry.amount))}
                        </b>
                      </li>
                    ))}
                  </ul>
                ) : <p className="panel-muted">No wallet activity.</p>}
              </section>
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
