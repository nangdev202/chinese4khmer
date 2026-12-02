import { LifeBuoy } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { adminApi } from '../../api'
import { MessageThread, ReplyBox } from '../../components/panel/MessageThread'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { SearchBox } from '../../components/panel/SearchBox'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import { formatDateTime, timeAgo } from '../../utils/format'

const FILTERS = ['status', 'q'] as const
const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'Open', label: 'Open' },
  { value: 'Answered', label: 'Answered' },
  { value: 'Closed', label: 'Closed' },
]

export function AdminSupportPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { status: filters.status, q: filters.q, page: filters.page, pageSize: 20 }
  const { data, loading, error, reload } = useAsync(() => adminApi.tickets(query), JSON.stringify(query))

  return (
    <>
      <PanelHeader description="Open tickets need a reply. Customers see your answers in their account." title="Support" />
      <div className="panel-toolbar">
        <div className="panel-segmented" role="group" aria-label="Ticket status">
          {STATUS_TABS.map((tab) => (
            <button aria-pressed={filters.status === tab.value} key={tab.label} onClick={() => setFilters({ status: tab.value })} type="button">{tab.label}</button>
          ))}
        </div>
        <SearchBox onChange={(q) => setFilters({ q })} placeholder="Search subject, email or #" value={filters.q} />
      </div>
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <section className={`panel-card panel-card-flush${loading ? ' is-refreshing' : ''}`}>
            {data.items.length ? (
              <ul className="ticket-list">
                {data.items.map((ticket) => (
                  <li key={ticket.id}>
                    <Link to={`/admin/support/${ticket.id}`}>
                      <div>
                        <b>#{ticket.id} · {ticket.subject}</b>
                        <small>{ticket.name} · {ticket.email}{ticket.orderId ? ` · order #${ticket.orderId}` : ''}</small>
                      </div>
                      <div className="ticket-list-meta">
                        <StatusBadge status={ticket.status} />
                        <small>{ticket.replies} repl{ticket.replies === 1 ? 'y' : 'ies'} · {timeAgo(ticket.lastReplyAt ?? ticket.createdAt)}</small>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={<LifeBuoy size={20} />} title="No tickets here" />}
            <Pagination onPage={(page) => setFilters({ page })} page={data.page} pageSize={data.pageSize} total={data.total} />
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
