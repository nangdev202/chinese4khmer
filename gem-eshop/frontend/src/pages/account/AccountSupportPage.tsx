import { useEffect, useState } from 'react'
import { LifeBuoy, Plus } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supportApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { SupportTicketForm } from '../../components/features/SupportTicketForm'
import { MessageThread, ReplyBox } from '../../components/panel/MessageThread'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useLanguage } from '../../i18n'
import type { StoreOrder } from '../../types/store'
import { formatDateTime, timeAgo } from '../../utils/format'
import { ticketStatusKey } from './accountLabels'

export function AccountSupportPage({ orders }: { orders: StoreOrder[] }) {
  const { customer } = useSession()
  const { language, t } = useLanguage()
  const locale = language === 'km' ? 'km-KH' : 'en-US'
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const orderFromUrl = searchParams.get('order') ?? undefined
  const [composing, setComposing] = useState(Boolean(orderFromUrl))
  const { data, loading, error, reload } = useAsync(() => supportApi.list(), customer?.id ?? '')

  return (
    <>
      <PanelHeader
        actions={!composing && (
          <button className="panel-button panel-button-primary" onClick={() => setComposing(true)} type="button">
            <Plus size={15} aria-hidden="true" /> {t('newTicket')}
          </button>
        )}
        description={t('supportDescription')}
        title={t('supportTitle')}
      />
      {composing && (
        <section className="panel-card">
          <h2>{t('newTicket')}</h2>
          <SupportTicketForm
            customer={customer}
            defaultOrderId={orderFromUrl}
            onCreated={(ticketId) => navigate(`/account/support/${ticketId}`)}
            orders={orders}
          />
        </section>
      )}
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (data.length ? (
          <section className="panel-card panel-card-flush">
            <ul className="ticket-list">
              {data.map((ticket) => (
                <li key={ticket.id}>
                  <Link to={`/account/support/${ticket.id}`}>
                    <div>
                      <b>{ticket.subject}</b>
                      <small>#{ticket.id}{ticket.orderId ? ` · ${t('orderTitle', { id: ticket.orderId })}` : ''} · {t('lastActivity', { date: timeAgo(ticket.lastReplyAt ?? ticket.createdAt, locale) })}</small>
                    </div>
                    <div className="ticket-list-meta">
                      <StatusBadge label={t(ticketStatusKey[ticket.status])} status={ticket.status} />
                      <small>{t('repliesCount', { count: ticket.replies })}</small>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : !composing && (
          <EmptyState icon={<LifeBuoy size={20} />} title={t('noTickets')}>
            <p>{t('noTicketsDescription')}</p>
            <button className="panel-button panel-button-primary" onClick={() => setComposing(true)} type="button">{t('newTicket')}</button>
          </EmptyState>
        ))}
      </PanelState>
    </>
  )
}

export function AccountTicketPage() {
  const { ticketId = '' } = useParams()
  const { language, t } = useLanguage()
  const locale = language === 'km' ? 'km-KH' : 'en-US'
  const { data, loading, error, reload, setData } = useAsync(() => supportApi.thread(ticketId), ticketId)
  const action = useAction()
  const ticket = data?.ticket

  useEffect(() => {
    if (loading || action.pending) return
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') reload()
    }, 5000)
    return () => window.clearInterval(interval)
  }, [action.pending, loading, reload])

  async function reply(body: string) {
    const thread = await action.run(() => supportApi.reply(ticketId, body))
    if (thread) setData(thread)
    return Boolean(thread)
  }

  async function close() {
    const thread = await action.run(() => supportApi.close(ticketId))
    if (thread) setData(thread)
  }

  return (
    <>
      <PanelHeader
        actions={ticket && ticket.status !== 'Closed' && (
          <button className="panel-button" disabled={action.pending} onClick={() => void close()} type="button">{t('closeTicket')}</button>
        )}
        back={{ to: '/account/support', label: t('supportTitle') }}
        description={ticket && `#${ticket.id} · ${formatDateTime(ticket.createdAt, locale)}`}
        title={ticket ? <>{ticket.subject} <StatusBadge label={t(ticketStatusKey[ticket.status])} status={ticket.status} /></> : `#${ticketId}`}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && ticket && (
          <section className="panel-card panel-thread-card">
            {ticket.orderId && (
              <p className="panel-hint"><Link className="panel-link" to={`/account/orders/${ticket.orderId}`}>{t('orderTitle', { id: ticket.orderId })}</Link></p>
            )}
            <MessageThread locale={locale} messages={data.messages} viewer="customer" />
            {ticket.status === 'Closed' && <p className="panel-muted">{t('ticketClosedNote')}</p>}
            <ReplyBox
              error={action.error}
              onSend={reply}
              pending={action.pending}
              placeholder={t('replyPlaceholder')}
              sendLabel={t('sendReply')}
            />
          </section>
        )}
      </PanelState>
    </>
  )
}
