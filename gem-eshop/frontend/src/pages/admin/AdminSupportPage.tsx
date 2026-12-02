import { useEffect } from 'react'
import { LifeBuoy } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { adminApi } from '../../api'
import { CustomerCell } from '../../components/panel/CustomerCell'
import { MessageThread, ReplyBox } from '../../components/panel/MessageThread'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { FilterBar } from '../../components/panel/FilterBar'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import { formatDateTime, timeAgo } from '../../utils/format'

const FILTERS = ['status', 'q', 'pageSize'] as const

export function AdminSupportPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { status: filters.status, q: filters.q, page: filters.page, pageSize: Number(filters.pageSize) || 20 }
  const { data, loading, error, reload } = useAsync(() => adminApi.tickets(query), JSON.stringify(query))
  const counts = data?.summary
  const tabs = [
    { value: '', label: 'All', count: counts?.total },
    { value: 'Open', label: 'Open', count: counts?.open },
    { value: 'Answered', label: 'Answered', count: counts?.answered },
    { value: 'Closed', label: 'Closed', count: counts?.closed },
  ]

  return (
    <>
      <PanelHeader
        actions={<RefreshButton autoKey="support" loading={loading} onRefresh={reload} />}
        description="Open tickets need a reply. Customers see your answers in their account."
        title="Support"
      />
      <FilterBar
        noun="ticket"
        onChange={setFilters}
        search={{ placeholder: 'Search subject, email or #' }}
        tabs={{ key: 'status', label: 'Ticket status', options: tabs }}
        total={data?.total}
        values={filters}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <section className={`panel-card panel-card-flush${loading ? ' is-refreshing' : ''}`}>
            {data.items.length ? (
              <ul className="ticket-list">
                {data.items.map((ticket) => (
                  <li key={ticket.id}>
                    <Link className={ticket.status === 'Open' ? 'is-open' : undefined} to={`/admin/support/${ticket.id}`}>
                      <CustomerCell
                        name={ticket.name}
                        sub={<>{ticket.name} · {ticket.email}{ticket.orderId ? ` · order #${ticket.orderId}` : ''}</>}
                        title={<b><span className="ticket-id">#{ticket.id}</span> {ticket.subject}</b>}
                      />
                      <div className="ticket-list-meta">
                        <StatusBadge status={ticket.status} />
                        <small>{ticket.replies} repl{ticket.replies === 1 ? 'y' : 'ies'} · {timeAgo(ticket.lastReplyAt ?? ticket.createdAt)}</small>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={<LifeBuoy size={20} />} title="No tickets here" />}
            <Pagination onPage={(page) => setFilters({ page })} onPageSize={(pageSize) => setFilters({ pageSize })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
    </>
  )
}

export function AdminTicketPage() {
  const { ticketId = '' } = useParams()
  const { data, loading, error, reload, setData } = useAsync(() => adminApi.ticket(ticketId), ticketId)
  const action = useAction()
  const ticket = data?.ticket

  useEffect(() => {
    if (loading || action.pending) return
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') reload()
    }, 5000)
    return () => window.clearInterval(interval)
  }, [action.pending, loading, reload])

  async function reply(body: string, close = false) {
    const thread = await action.run(() => adminApi.replyTicket(ticketId, body, close))
    if (thread) setData(thread)
    return Boolean(thread)
  }

  async function setStatus(status: 'Open' | 'Closed') {
    const thread = await action.run(() => adminApi.setTicketStatus(ticketId, status))
    if (thread) setData(thread)
  }

  return (
    <>
      <PanelHeader
        actions={ticket && (
          ticket.status === 'Closed'
            ? <button className="panel-button" disabled={action.pending} onClick={() => void setStatus('Open')} type="button">Reopen</button>
            : <button className="panel-button" disabled={action.pending} onClick={() => void setStatus('Closed')} type="button">Close ticket</button>
        )}
        back={{ to: '/admin/support', label: 'Support' }}
        description={ticket && `${ticket.name} · ${ticket.email} · opened ${formatDateTime(ticket.createdAt)}`}
        title={ticket ? <>{ticket.subject} <StatusBadge status={ticket.status} /></> : `Ticket #${ticketId}`}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && ticket && (
          <section className="panel-card panel-thread-card">
            {ticket.orderId && (
              <p className="panel-hint">About <Link className="panel-link" to={`/admin/orders/${ticket.orderId}`}>order #{ticket.orderId}</Link></p>
            )}
            <MessageThread messages={data.messages} viewer="staff" />
            <ReplyBox
              error={action.error}
              extraActions={(body, clear) => ticket.status !== 'Closed' && (
                <button
                  className="panel-button"
                  disabled={action.pending || !body}
                  onClick={() => void reply(body, true).then((sent) => { if (sent) clear() })}
                  type="button"
                >
                  Reply &amp; close
                </button>
              )}
              onSend={(body) => reply(body)}
              pending={action.pending}
              placeholder="Write a reply to the customer…"
              sendLabel="Send reply"
            />
          </section>
        )}
      </PanelState>
    </>
  )
}
