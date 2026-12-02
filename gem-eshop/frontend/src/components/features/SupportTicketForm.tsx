import { useState } from 'react'
import type { FormEvent } from 'react'
import { Send } from 'lucide-react'
import { supportApi } from '../../api'
import { useLanguage } from '../../i18n'
import type { StoreCustomer, StoreOrder } from '../../types/store'

type SupportTicketFormProps = {
  customer: StoreCustomer | null
  /** The customer's orders, offered as "related order" (signed-in only). */
  orders?: StoreOrder[]
  defaultOrderId?: string
  onCreated: (ticketId: string) => void
}

/** Opens a support ticket. Guests enter name and email; signed-in customers can link an order. */
export function SupportTicketForm({ customer, orders = [], defaultOrderId, onCreated }: SupportTicketFormProps) {
  const { t } = useLanguage()
  const [name, setName] = useState(customer?.name ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const [subject, setSubject] = useState(defaultOrderId ? `Order #${defaultOrderId}` : '')
  const [message, setMessage] = useState('')
  const [orderId, setOrderId] = useState(defaultOrderId ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const ticketId = await supportApi.create({
        name: (customer?.name ?? name).trim(),
        email: (customer?.email ?? email).trim(),
        subject: subject.trim(),
        message: message.trim(),
        ...(customer && orderId ? { orderId } : {}),
      })
      setSubject('')
      setMessage('')
      onCreated(ticketId)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to send your request')
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="panel-form support-form" onSubmit={(event) => void submit(event)}>
      {!customer && (
        <div className="panel-field-row">
          <label className="panel-field"><span>{t('fullName')}</span>
            <input autoComplete="name" className="panel-input" maxLength={100} onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <label className="panel-field"><span>{t('email')}</span>
            <input autoComplete="email" className="panel-input" maxLength={254} onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
          </label>
        </div>
      )}
      {customer && orders.length > 0 && (
        <label className="panel-field"><span>{t('ticketOrder')}</span>
          <select className="panel-select" onChange={(event) => setOrderId(event.target.value)} value={orderId}>
            <option value="">{t('ticketNoOrder')}</option>
            {orders.map((order) => <option key={order.id} value={order.id}>#{order.id} · ${order.total.toFixed(2)}</option>)}
          </select>
        </label>
      )}
      <label className="panel-field"><span>{t('ticketSubject')}</span>
        <input className="panel-input" maxLength={150} onChange={(event) => setSubject(event.target.value)} required value={subject} />
      </label>
      <label className="panel-field"><span>{t('ticketMessage')}</span>
        <textarea className="panel-input" maxLength={5000} onChange={(event) => setMessage(event.target.value)} required rows={5} value={message} />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="panel-button panel-button-primary" disabled={pending} type="submit">
        <Send size={14} aria-hidden="true" /> {pending ? t('sendingTicket') : t('submitTicket')}
      </button>
    </form>
  )
}
