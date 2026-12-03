import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { BellRing, CheckCircle2, CircleAlert, CreditCard, Megaphone, RotateCw, Send, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { useAction, useAsync } from '../../hooks/useAsync'
import type { Integrations, StoreSettings } from '../../types/admin'
import { formatDateTime } from '../../utils/format'

function Check({ ok, label, hint }: { ok: boolean; label: string; hint?: ReactNode }) {
  return (
    <li className={`setup-check ${ok ? 'is-ok' : 'is-missing'}`}>
      {ok ? <CheckCircle2 size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
      <span><b>{label}</b>{hint && <small>{hint}</small>}</span>
    </li>
  )
}

/** Today's Bakong API requests: used vs. daily cap, with the share the day's pace allows so far. */
function BakongUsage({ checks }: { checks: NonNullable<Integrations['khqr']['checks']> }) {
  const used = Math.min(100, (checks.used / checks.limit) * 100)
  const paced = Math.min(100, (checks.paced / checks.limit) * 100)
  const pace = checks.exhausted
    ? `Limit reached: automatic KHQR confirmation resumes ${formatDateTime(checks.resetsAt)}. Confirm payments manually until then.`
    : checks.intervalSeconds === null
      ? 'Ahead of pace: only last-chance checks and customer requests until the budget catches up.'
      : checks.headroom < 6
        ? 'Budget getting tight: open QRs are checked at 2 and 5 minutes, then once after they expire.'
        : 'Open QRs are checked a few times in their first 8 minutes (more often while the customer watches), once after expiry, and right away when the customer comes back from their bank app.'
  return (
    <span className={`bakong-usage${checks.exhausted ? ' is-exhausted' : ''}`}>
      <span className="bakong-usage-line">
        Bakong checks today: <b>{checks.used}</b> / {checks.limit} · resets {formatDateTime(checks.resetsAt)}
      </span>
      <span className="bakong-usage-bar" role="img" aria-label={`${checks.used} of ${checks.limit} requests used`}>
        <span className="bakong-usage-fill" style={{ width: `${used}%` }} />
        <span className="bakong-usage-pace" style={{ left: `${paced}%` }} title="Budget the day's pace allows so far" />
      </span>
      <span className="bakong-usage-line">{pace}</span>
    </span>
  )
}

const KIND_LABELS: Record<string, string> = {
  priority: 'Customer asked',
  essential: 'After expiry',
  scheduled: 'Background',
}

const OUTCOME_STATUS: Record<string, string> = { ok: 'Paid', error: 'Failed', unsupported: 'Pending', quota: 'Failed', token: 'Failed' }

/** How KHQR checks are running and today's request log, so the daily usage can be explained. */
function BakongChecker({ checker }: { checker: NonNullable<Integrations['khqr']['checker']> }) {
  const counts = checker.requests.reduce<Record<string, number>>((all, request) => {
    all[request.kind] = (all[request.kind] ?? 0) + 1
    return all
  }, {})
  const failed = checker.requests.filter((request) => request.outcome !== 'ok').length
  return (
    <span className="bakong-checker">
      <span className="bakong-usage-line">
        Batched lookup: <b>{checker.batchLookup === 'available' ? 'on (one request covers every open QR)' : checker.batchLookup === 'unavailable' ? 'not allowed for this token (one request per QR)' : 'not tried yet'}</b>
      </span>
      {checker.pausedUntil && (
        <span className="bakong-usage-line bakong-checker-paused">
          Background checks paused until {formatDateTime(checker.pausedUntil)} after a failed request: {checker.pauseReason}
        </span>
      )}
      {checker.requests.length > 0 && (
        <details className="bakong-log">
          <summary>
            Today's requests: {Object.entries(counts).map(([kind, count]) => `${count} ${KIND_LABELS[kind]?.toLowerCase() ?? kind}`).join(' · ')}
            {failed > 0 && <b> · {failed} failed</b>}
          </summary>
          <table className="panel-table panel-table-compact">
            <thead><tr><th>Time</th><th>Why</th><th>QRs</th><th>Orders</th><th>Result</th></tr></thead>
            <tbody>
              {checker.requests.map((request) => (
                <tr key={request.id}>
                  <td>{new Date(request.createdAt).toLocaleTimeString()}</td>
                  <td>{KIND_LABELS[request.kind] ?? request.kind}</td>
                  <td>{request.endpoint.endsWith('_list') ? `${request.qrCount} (batch)` : request.qrCount}</td>
                  <td>{request.orderIds?.split(',').map((id) => <Link key={id} to={`/admin/orders/${id}`}>#{id} </Link>)}</td>
                  <td>
                    <StatusBadge label={request.outcome === 'ok' ? 'OK' : request.outcome} status={OUTCOME_STATUS[request.outcome] ?? 'Failed'} />
                    {request.message && <small>{request.httpStatus ? `HTTP ${request.httpStatus} · ` : ''}{request.message}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </span>
  )
}

const METHOD_SWITCHES = [
  { key: 'methodKhqr', label: 'Bakong KHQR' },
  { key: 'methodCard', label: 'Card (Stripe)' },
  { key: 'methodTelegram', label: 'Telegram' },
  { key: 'methodWallet', label: 'Wallet balance' },
] as const

/** Announcement banner, ordering and payment switches (stored in the database, applied within ~15 seconds). */
function StoreControlsForm({ initial }: { initial: StoreSettings }) {
  const [form, setForm] = useState(initial)
  const [notice, setNotice] = useState('')
  const { pending, error, run } = useAction()
  const set = <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
    setNotice('')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!form.orderingEnabled && initial.orderingEnabled && !window.confirm('Pause ordering? Customers will not be able to place new orders until you turn it back on.')) return
    const { updatedAt: _updatedAt, ...changes } = form
    const saved = await run(() => adminApi.updateStoreSettings(changes))
    if (saved) {
      setForm(saved)
      setNotice('Saved. The storefront picks this up within a few seconds.')
    }
  }

  return (
    <form className="panel-form" onSubmit={(event) => void save(event)}>
      <div className="store-control">
        <label className="panel-switch">
          <input checked={form.orderingEnabled} onChange={(event) => set('orderingEnabled', event.target.checked)} type="checkbox" />
          <span><Store size={15} aria-hidden="true" /> <b>Accept new orders</b></span>
        </label>
        {!form.orderingEnabled && (
          <label className="panel-field"><span>Message shown at checkout while paused</span>
            <input className="panel-input" maxLength={300} onChange={(event) => set('orderingPausedMessage', event.target.value)} required value={form.orderingPausedMessage} />
          </label>
        )}
        <small className="panel-muted">Pausing blocks new orders (checkout and API). Existing unpaid orders can still be paid.</small>
      </div>
      <div className="store-control">
        <label className="panel-switch">
          <input checked={form.announcementEnabled} onChange={(event) => set('announcementEnabled', event.target.checked)} type="checkbox" />
          <span><Megaphone size={15} aria-hidden="true" /> <b>Announcement banner</b></span>
        </label>
        {form.announcementEnabled && (
          <div className="panel-field-row">
            <label className="panel-field"><span>English</span>
              <input className="panel-input" maxLength={200} onChange={(event) => set('announcementEn', event.target.value)} placeholder="e.g. 10% bonus diamonds this weekend" value={form.announcementEn} />
            </label>
            <label className="panel-field"><span>Khmer</span>
              <input className="panel-input" maxLength={200} onChange={(event) => set('announcementKm', event.target.value)} placeholder="Optional; English is used if empty" value={form.announcementKm} />
            </label>
          </div>
        )}
        <small className="panel-muted">Replaces the default text in the bar at the top of the store.</small>
      </div>
      <fieldset className="store-control">
        <legend><CreditCard size={15} aria-hidden="true" /> <b>Payment methods offered at checkout</b></legend>
        <div className="store-method-grid">
          {METHOD_SWITCHES.map(({ key, label }) => (
            <label className="panel-switch" key={key}>
              <input checked={form[key]} onChange={(event) => set(key, event.target.checked)} type="checkbox" />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <small className="panel-muted">Turning a method off hides it at checkout and blocks new orders with it. A method also needs its keys in backend/.env (see below).</small>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      <div className="store-control-foot">
        <button className="panel-button panel-button-primary" disabled={pending} type="submit">Save store settings</button>
        {initial.updatedAt && <small className="panel-muted">Last changed {formatDateTime(initial.updatedAt)}</small>}
      </div>
    </form>
  )
}

/** Integration status (read from backend/.env, never editable here) and the Telegram alert outbox. */
export function AdminSettingsPage() {
  const integrations = useAsync(() => adminApi.integrations(), 'integrations')
  const store = useAsync(() => adminApi.storeSettings(), 'store-settings')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const outbox = useAsync(() => adminApi.notifications({ status, page, pageSize: 15 }), `${status}:${page}`)
  const action = useAction()
  const [notice, setNotice] = useState('')
  const config = integrations.data

  async function sendTest() {
    setNotice('')
    if (await action.run(() => adminApi.sendTestAlert().then(() => true))) {
      setNotice('Test alert queued. It should arrive in Telegram within a few seconds.')
      window.setTimeout(outbox.reload, 2500)
    }
  }

  async function retry(id: string) {
    if (await action.run(() => adminApi.retryNotification(id).then(() => true))) window.setTimeout(outbox.reload, 1500)
  }

  return (
    <>
      <PanelHeader description="Store controls take effect right away. Payment methods and alerts are configured in backend/.env; this page shows what is active." title="Settings & alerts" />
      <section className="panel-card">
        <h2><Store size={16} aria-hidden="true" /> Store controls</h2>
        <PanelState error={store.error} hasData={Boolean(store.data)} loading={store.loading} onRetry={store.reload}>
          {store.data && <StoreControlsForm initial={store.data} key={store.data.updatedAt ?? 'defaults'} />}
        </PanelState>
      </section>
      <PanelState error={integrations.error} hasData={Boolean(config)} loading={integrations.loading} onRetry={integrations.reload}>
        {config && (
          <div className="panel-grid-2">
            <section className="panel-card">
              <h2>Payment methods</h2>
              <ul className="setup-checks">
                <Check
                  hint={config.khqr.configured
                    ? <>
                        {config.khqr.merchantName ?? 'Merchant'} · {config.khqr.currencies.join(', ')}
                        {config.khqr.checks && <BakongUsage checks={config.khqr.checks} />}
                        {config.khqr.checker && <BakongChecker checker={config.khqr.checker} />}
                      </>
                    : 'Set BAKONG_API_TOKEN, BAKONG_ACCOUNT_ID and BAKONG_MERCHANT_NAME'}
                  label="Bakong KHQR"
                  ok={config.khqr.configured}
                />
                <Check
                  hint={config.card.configured
                    ? config.card.webhook ? 'Webhook verified instantly' : 'No webhook secret: payments confirm by polling (up to 30s)'
                    : 'Set STRIPE_SECRET_KEY'}
                  label="Card (Stripe)"
                  ok={config.card.configured}
                />
                <Check
                  hint={config.telegram.configured
                    ? `Invoices in ${config.telegram.currency === 'XTR' ? 'Telegram Stars' : config.telegram.currency} · updates: ${config.telegram.updates}`
                    : 'Set TELEGRAM_BOT_TOKEN'}
                  label="Telegram payments"
                  ok={config.telegram.configured}
                />
              </ul>
            </section>
            <section className="panel-card">
              <div className="panel-card-head">
                <h2>Telegram admin alerts</h2>
                <button className="panel-button" disabled={action.pending || !config.alerts.configured} onClick={() => void sendTest()} type="button">
                  <Send size={14} aria-hidden="true" /> Send test
                </button>
              </div>
              <ul className="setup-checks">
                <Check hint={config.alerts.botConfigured ? undefined : 'Set TELEGRAM_BOT_TOKEN (from @BotFather)'} label="Bot token" ok={config.alerts.botConfigured} />
                <Check hint={config.alerts.adminChatConfigured ? undefined : 'Send /chatid to your bot, then set TELEGRAM_ADMIN_CHAT_ID'} label="Admin chat" ok={config.alerts.adminChatConfigured} />
              </ul>
              <p className="panel-muted">Alerts sent for (TELEGRAM_ALERT_EVENTS):</p>
              <div className="panel-chips">
                {config.alerts.events.map((event) => (
                  <span className={`panel-chip${event.enabled ? ' is-on' : ''}`} key={event.type}>{event.type}</span>
                ))}
              </div>
              {notice && <p className="form-success" role="status">{notice}</p>}
              {action.error && <p className="form-error" role="alert">{action.error}</p>}
            </section>
          </div>
        )}
      </PanelState>

      <section className="panel-card panel-card-flush">
        <div className="panel-card-head panel-card-head-padded">
          <div>
            <h2><BellRing size={16} aria-hidden="true" /> Alert outbox</h2>
            <p>Alerts are stored first and retried with backoff, so none are lost while Telegram is unreachable.</p>
          </div>
          <div className="panel-toolbar-inline">
            <select aria-label="Alert status" className="panel-select" onChange={(event) => { setStatus(event.target.value); setPage(1) }} value={status}>
              <option value="">All ({Object.values(outbox.data?.counts ?? {}).reduce((sum, count) => sum + count, 0)})</option>
              {['Pending', 'Sent', 'Failed'].map((value) => <option key={value} value={value}>{value} ({outbox.data?.counts[value] ?? 0})</option>)}
            </select>
            <button aria-label="Refresh outbox" className="panel-icon-button" onClick={outbox.reload} type="button"><RotateCw size={15} /></button>
          </div>
        </div>
        <PanelState error={outbox.error} hasData={Boolean(outbox.data)} loading={outbox.loading} onRetry={outbox.reload}>
          {outbox.data && (outbox.data.items.length ? (
            <>
              <ul className="outbox-list">
                {outbox.data.items.map((item) => (
                  <li key={item.id}>
                    <div className="outbox-head">
                      <StatusBadge status={item.status} />
                      <span>{item.eventType ?? 'message'}{item.orderId && <> · <Link className="panel-link" to={`/admin/orders/${item.orderId}`}>order #{item.orderId}</Link></>}</span>
                      <small>{formatDateTime(item.sentAt ?? item.createdAt)} · {item.attempts} attempt{item.attempts === 1 ? '' : 's'}</small>
                      {item.status !== 'Sent' && (
                        <button className="panel-button panel-button-small" disabled={action.pending} onClick={() => void retry(item.id)} type="button">Retry now</button>
                      )}
                    </div>
                    {/* Alert bodies are Telegram HTML; show them as plain text. */}
                    <p className="outbox-body">{item.body.replace(/<[^>]+>/g, '')}</p>
                    {item.lastError && <small className="panel-error-text">{item.lastError}</small>}
                  </li>
                ))}
              </ul>
              <Pagination onPage={setPage} page={outbox.data.page} pageSize={outbox.data.pageSize} total={outbox.data.total} />
            </>
          ) : <EmptyState icon={<BellRing size={20} />} title="No alerts yet" />)}
        </PanelState>
      </section>
    </>
  )
}
