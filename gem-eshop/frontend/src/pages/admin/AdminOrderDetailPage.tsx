import { useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle2, ExternalLink, PackageCheck, Undo2 } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { adminApi } from '../../api'
import { ReceiptButton } from '../../components/features/OrderReceipt'
import { NotesPanel } from '../../components/panel/NotesPanel'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { Timeline } from '../../components/panel/Timeline'
import { useAction, useAsync } from '../../hooks/useAsync'
import type { AdminOrderDetail, OrderLine } from '../../types/admin'
import { formatAmount, formatDateTime } from '../../utils/format'
import { allowedTransitions, describeAdminEvent, methodName } from './adminLabels'

/** One order line with its delivery form (code, key, link or instructions). */
function DeliveryRow({ orderId, line, paid, onSaved }: {
  orderId: string
  line: OrderLine
  paid: boolean
  onSaved: (detail: AdminOrderDetail) => void
}) {
  const delivered = line.delivery.status === 'Delivered'
  const [editing, setEditing] = useState(false)
  const [data, setData] = useState(line.delivery.data ?? '')
  const { pending, error, run } = useAction()

  async function save(status: 'Pending' | 'Delivered', event?: FormEvent) {
    event?.preventDefault()
    const detail = await run(() => adminApi.deliverItem(orderId, line.id, { status, data: status === 'Delivered' ? data : line.delivery.data }))
    if (detail) {
      onSaved(detail)
      setEditing(false)
    }
  }

  return (
    <li className="delivery-row">
      <div className="delivery-row-head">
        <div>
          <b>{line.productName}</b>
          <small>
            {formatAmount(line.unitPrice)}
            {line.playerId && <> · Player ID <code>{line.playerId}</code></>}
          </small>
        </div>
        <StatusBadge status={line.delivery.status} />
      </div>
      {delivered && !editing && (
        <div className="delivery-data">
          {line.delivery.data ? <pre>{line.delivery.data}</pre> : <span>No details recorded (e.g. a top-up sent directly).</span>}
          <small>Delivered {formatDateTime(line.delivery.deliveredAt)}</small>
        </div>
      )}
      {paid && (editing || !delivered) ? (
        <form className="delivery-form" onSubmit={(event) => void save('Delivered', event)}>
          <textarea
            aria-label={`Delivery details for ${line.productName}`}
            maxLength={5000}
            onChange={(event) => setData(event.target.value)}
            placeholder="Code, licence key, download link or note for the customer (optional for top-ups)"
            rows={3}
            value={data}
          />
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="delivery-form-actions">
            {editing && <button className="panel-button" onClick={() => setEditing(false)} type="button">Cancel</button>}
            <button className="panel-button panel-button-primary" disabled={pending} type="submit">
              <CheckCircle2 size={14} aria-hidden="true" /> {delivered ? 'Save' : 'Mark delivered'}
            </button>
          </div>
        </form>
      ) : paid && delivered ? (
        <div className="delivery-form-actions">
          <button className="panel-button" onClick={() => setEditing(true)} type="button">Edit details</button>
          <button className="panel-button" disabled={pending} onClick={() => void save('Pending')} type="button">
            <Undo2 size={14} aria-hidden="true" /> Mark not delivered
          </button>
        </div>
      ) : !paid ? (
        <p className="panel-muted">Delivery unlocks once the order is paid.</p>
      ) : null}
    </li>
  )
}

function StatusForm({ detail, onSaved }: { detail: AdminOrderDetail; onSaved: (detail: AdminOrderDetail) => void }) {
  const options = allowedTransitions[detail.order.status] ?? []
  const [status, setStatus] = useState(options[0] ?? '')
  const [note, setNote] = useState('')
  const { pending, error, run } = useAction()

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!status) return
    if (status === 'Paid' && !window.confirm('Mark this order as paid manually? Only do this after confirming the money arrived.')) return
    const updated = await run(async () => {
      await adminApi.updateOrderStatus(detail.order.id, status as AdminOrderDetail['order']['status'], note.trim() || undefined)
      return adminApi.order(detail.order.id)
    })
    if (updated) {
      onSaved(updated)
      setNote('')
      setStatus((allowedTransitions[updated.order.status] ?? [])[0] ?? '')
    }
  }

  if (!options.length) return null
  return (
    <form className="panel-form" onSubmit={(event) => void submit(event)}>
      <label className="panel-field">
        <span>Change status to</span>
        <select className="panel-select" onChange={(event) => setStatus(event.target.value)} value={status}>
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <label className="panel-field">
        <span>Note (kept in the timeline)</span>
        <input className="panel-input" maxLength={300} onChange={(event) => setNote(event.target.value)} placeholder="e.g. Paid in cash at the shop" value={note} />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="panel-button panel-button-primary" disabled={pending} type="submit">Update status</button>
    </form>
  )
}

export function AdminOrderDetailPage() {
  const { orderId = '' } = useParams()
  const { data, loading, error, reload, setData } = useAsync(() => adminApi.order(orderId), orderId)
  const order = data?.order
  const deliveredCount = data?.items.filter((item) => item.delivery.status === 'Delivered').length ?? 0

  return (
    <>
      <PanelHeader
        actions={data ? <ReceiptButton lines={data.items} order={data.order} /> : undefined}
        back={{ to: '/admin/orders', label: 'Orders' }}
        description={order ? `Placed ${formatDateTime(order.createdAt)}` : undefined}
        title={<>Order #{orderId} {order && <StatusBadge status={order.status} />}</>}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && order && (
          <div className="panel-detail">
            <div className="panel-detail-main">
              <section className="panel-card">
                <div className="panel-card-head">
                  <h2>Items &amp; delivery</h2>
                  <span className="panel-muted">{deliveredCount} of {data.items.length} delivered</span>
                </div>
                <ul className="delivery-list">
                  {data.items.map((line) => (
                    <DeliveryRow key={`${line.id}-${line.delivery.status}`} line={line} onSaved={setData} orderId={order.id} paid={order.status === 'Paid'} />
                  ))}
                </ul>
                {order.discount ? (
                  <div className="panel-total panel-total-discount">
                    <span>Discount{order.promotionCode ? <> · <code className="promo-code">{order.promotionCode}</code></> : ' (automatic)'}</span>
                    <b>−{formatAmount(order.discount)}</b>
                  </div>
                ) : null}
                <div className="panel-total"><span>Total</span><b>{formatAmount(order.total)}</b></div>
              </section>

              <section className="panel-card panel-card-flush">
                <div className="panel-card-head panel-card-head-padded"><h2>Payment attempts</h2></div>
                {data.payments.length ? (
                  <div className="panel-table-wrap">
                    <table className="panel-table">
                      <thead><tr><th>Provider</th><th>Amount</th><th>Status</th><th>Reference</th><th>Created</th></tr></thead>
                      <tbody>
                        {data.payments.map((payment) => (
                          <tr key={payment.id}>
                            <td><b>{payment.provider}</b><small>{methodName(payment.method)}</small></td>
                            <td>{formatAmount(payment.amount, payment.currency)}{payment.exchangeRate && <small>@ ៛{payment.exchangeRate}/$</small>}</td>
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
                ) : <EmptyState title="No payment attempts yet" />}
              </section>

              <section className="panel-card">
                <div className="panel-card-head"><h2>Timeline</h2></div>
                {data.events.length ? <Timeline describe={describeAdminEvent} events={data.events} /> : <EmptyState title="No events recorded" />}
              </section>
            </div>

            <aside className="panel-detail-side">
              <section className="panel-card">
                <h2>Customer</h2>
                <dl className="panel-dl">
                  <dt>Name</dt><dd>{order.name}</dd>
                  <dt>Email</dt><dd><a href={`mailto:${order.email}`}>{order.email}</a></dd>
                  {data.customer && (
                    <>
                      <dt>Account</dt>
                      <dd><Link className="panel-link" to={`/admin/customers/${data.customer.id}`}>{data.customer.name} <ExternalLink size={12} aria-hidden="true" /></Link></dd>
                      <dt>Orders</dt><dd>{data.customer.orderCount} · {formatAmount(data.customer.paidTotal)} paid</dd>
                    </>
                  )}
                </dl>
              </section>
              <section className="panel-card">
                <h2>Payment</h2>
                <dl className="panel-dl">
                  <dt>Method</dt><dd>{methodName(order.paymentMethod)}</dd>
                  {order.paymentCurrency && order.paymentAmount !== undefined && (<><dt>Last QR</dt><dd>{formatAmount(order.paymentAmount, order.paymentCurrency)}</dd></>)}
                  <dt>Paid at</dt><dd>{formatDateTime(order.paidAt)}</dd>
                </dl>
              </section>
              <section className="panel-card">
                <h2>Status</h2>
                <StatusForm detail={data} key={order.status} onSaved={setData} />
                {order.status === 'Paid' && deliveredCount < data.items.length && (
                  <p className="panel-hint"><PackageCheck size={14} aria-hidden="true" /> Deliver the remaining items on the left.</p>
                )}
              </section>
              <NotesPanel entityId={order.id} entityType="order" />
            </aside>
          </div>
        )}
      </PanelState>
    </>
  )
}
