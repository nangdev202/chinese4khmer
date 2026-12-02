import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Banknote, CheckCircle2, Minus, PackageX, Plus, QrCode, RefreshCw, RotateCcw, Search, ShoppingBasket, Tag, Trash2, UserRound, X,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link } from 'react-router-dom'
import { adminApi, catalogApi } from '../../api'
import type { PosItem } from '../../api/admin'
import type { KhqrPayment } from '../../api/payments'
import { ReceiptButton } from '../../components/features/OrderReceipt'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { PanelState } from '../../components/panel/PanelState'
import { useAsync } from '../../hooks/useAsync'
import { usePaymentsConfig } from '../../hooks/usePaymentsConfig'
import type { OrderLine } from '../../types/admin'
import type { CartQuote, Product, ProductOption, StoreOrder } from '../../types/store'
import { formatAmount } from '../../utils/format'

type Entry = { key: string; product: Product; option?: ProductOption; playerId?: string; qty: number }
type Done = { order: StoreOrder; lines: OrderLine[]; change?: number; cashReceived?: number }

const MLBB = 'mlbb-kh'
const pad = (n: number) => String(n).padStart(2, '0')
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const needsPlayer = (product: Product) => product.category === 'Top-up'
const listPrice = (product: Product, option?: ProductOption) => option ? option.compareAtPrice ?? option.price : product.compareAtPrice ?? product.price

/** Expands quantities into one API item per unit (orders store one line per unit). */
function toItems(entries: Entry[]): PosItem[] {
  return entries.flatMap((entry) => Array.from({ length: entry.qty }, () => ({
    productId: entry.product.id,
    ...(entry.option ? { optionId: entry.option.id } : {}),
    ...(entry.playerId ? { playerId: entry.playerId } : {}),
  })))
}

/** Quick cash buttons: exact, then the next round notes above the total. */
function cashSuggestions(total: number) {
  const values = new Set<number>([Math.round(total * 100) / 100])
  for (const note of [1, 5, 10, 20, 50, 100]) {
    const rounded = Math.ceil(total / note) * note
    if (rounded > total) values.add(rounded)
    if (values.size >= 4) break
  }
  return [...values]
}

/** Package and player ID for a product before it goes on the ticket. */
function ProductPicker({ product, onAdd, onClose }: { product: Product; onAdd: (option: ProductOption | undefined, playerId?: string) => void; onClose: () => void }) {
  const [optionId, setOptionId] = useState(product.options?.[0]?.id ?? '')
  const [playerId, setPlayerId] = useState('')
  const [zoneId, setZoneId] = useState('')
  const option = product.options?.find((item) => item.id === optionId)
  const groups = useMemo(() => {
    const map = new Map<string, ProductOption[]>()
    for (const item of product.options ?? []) map.set(item.group || 'Packages', [...(map.get(item.group || 'Packages') ?? []), item])
    return [...map.entries()]
  }, [product.options])
  const isMlbb = product.id === MLBB
  const missing = needsPlayer(product) && (!playerId.trim() || (isMlbb && (!/^\d+$/.test(playerId.trim()) || !/^\d+$/.test(zoneId.trim()))))

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (missing || (product.options?.length && !option)) return
    onAdd(option, needsPlayer(product) ? (isMlbb ? `${playerId.trim()}(${zoneId.trim()})` : playerId.trim()) : undefined)
  }

  return (
    <div className="pos-picker-overlay" onClick={onClose} role="presentation">
      <form aria-label={`Add ${product.name}`} aria-modal="true" className="pos-picker" onClick={(event) => event.stopPropagation()} onSubmit={submit} role="dialog">
        <header>
          <img alt="" src={product.image} />
          <div><b>{product.name}</b><small>{product.category}</small></div>
          <button aria-label="Close" className="panel-icon-button" onClick={onClose} type="button"><X size={16} /></button>
        </header>
        {groups.length > 0 && (
          <div className="pos-picker-options">
            {groups.map(([group, options]) => (
              <fieldset key={group}>
                <legend>{group}</legend>
                <div>
                  {options.map((item) => (
                    <label className={item.id === optionId ? 'is-on' : undefined} key={item.id}>
                      <input checked={item.id === optionId} name="option" onChange={() => setOptionId(item.id)} type="radio" />
                      <span>{item.name}</span>
                      <b>{formatAmount(item.price)}{item.compareAtPrice && item.compareAtPrice > item.price && <s>{formatAmount(item.compareAtPrice)}</s>}</b>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        )}
        {needsPlayer(product) && (
          <div className="pos-picker-player">
            <label className="panel-field"><span>Player ID</span>
              {/* Autofocus: staff type the ID the customer reads out. */}
              <input autoFocus className="panel-input" inputMode={isMlbb ? 'numeric' : 'text'} onChange={(event) => setPlayerId(event.target.value)} required value={playerId} />
            </label>
            {isMlbb && (
              <label className="panel-field"><span>Zone ID</span>
                <input className="panel-input" inputMode="numeric" onChange={(event) => setZoneId(event.target.value)} required value={zoneId} />
              </label>
            )}
          </div>
        )}
        <footer>
          <span>{option ? option.name : product.name}</span>
          <button className="panel-button panel-button-primary" disabled={missing} type="submit">
            <Plus size={15} aria-hidden="true" /> Add · {formatAmount(option?.price ?? product.price)}
          </button>
        </footer>
      </form>
    </div>
  )
}

/** KHQR on the register screen; checks Bakong every few seconds until paid. */
function KhqrStep({ order, onPaid, onCancel }: { order: StoreOrder; onPaid: (order: StoreOrder) => void; onCancel: () => void }) {
  const config = usePaymentsConfig()
  const currencies = config?.methods.khqr.currencies ?? ['USD']
  const [currency, setCurrency] = useState<'USD' | 'KHR'>('USD')
  const qr = useAsync<KhqrPayment>(() => adminApi.posKhqr(order.id, currency), `${order.id}|${currency}`)
  const [status, setStatus] = useState('Waiting for the customer to scan…')
  const [busy, setBusy] = useState(false)
  const paidRef = useRef(false)
  const onPaidRef = useRef(onPaid)
  useEffect(() => { onPaidRef.current = onPaid })

  const [checking, setChecking] = useState(false)

  // Polls only read the order (the server asks Bakong within its daily budget); "Check now"
  // asks Bakong right away.
  const check = useCallback(async (now: boolean) => {
    if (now) setChecking(true)
    try {
      const result = await adminApi.posCheck(order.id, now)
      if (result.status === 'Paid' && !paidRef.current) {
        paidRef.current = true
        onPaidRef.current({ ...order, status: 'Paid', paidAt: result.paidAt })
      } else if (result.checksPaused) setStatus('Bakong\'s daily check limit is used up. Check the payment in your Bakong app, then confirm manually.')
      else if (result.expired) setStatus('The code expired. Switch currency or cancel and charge again.')
      else if (now) setStatus('Not received yet. It confirms automatically once the money arrives.')
    } catch {
      // The next poll retries.
    } finally {
      if (now) setChecking(false)
    }
  }, [order])

  useEffect(() => {
    const timer = window.setInterval(() => void check(false), 4000)
    return () => window.clearInterval(timer)
  }, [check])

  async function confirmManually() {
    if (!window.confirm('Mark this sale as paid? Only do this after you see the money in your Bakong app.')) return
    setBusy(true)
    try {
      const paid = await adminApi.updateOrderStatus(order.id, 'Paid', 'KHQR confirmed at the counter')
      paidRef.current = true
      onPaid(paid)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pos-khqr">
      <div className="pos-khqr-head">
        <b>Scan to pay · order #{order.id}</b>
        {currencies.length > 1 && (
          <div className="panel-segmented" role="group" aria-label="QR currency">
            {currencies.map((item) => (
              <button aria-pressed={currency === item} key={item} onClick={() => setCurrency(item)} type="button">{item}</button>
            ))}
          </div>
        )}
      </div>
      <div className="pos-khqr-card">
        <div className="pos-khqr-brand">KHQR</div>
        {qr.data ? (
          <>
            <span className="pos-khqr-amount">{formatAmount(qr.data.amount, qr.data.currency)}</span>
            <QRCodeSVG level="M" marginSize={1} size={220} value={qr.data.qr} />
            {qr.data.merchantName && <small>{qr.data.merchantName}</small>}
          </>
        ) : qr.error ? <p className="form-error" role="alert">{qr.error}</p> : <p className="panel-muted">Creating code…</p>}
      </div>
      <p className="pos-khqr-status" role="status"><span className="pos-pulse" aria-hidden="true" /> {status}</p>
      <div className="pos-khqr-actions">
        <button className="panel-button" disabled={busy} onClick={onCancel} type="button"><X size={14} aria-hidden="true" /> Cancel sale</button>
        <button className="panel-button" disabled={busy || checking} onClick={() => void check(true)} title="Ask Bakong now (customer says they paid)" type="button">
          <RefreshCw className={checking ? 'is-spinning' : undefined} size={14} aria-hidden="true" /> {checking ? 'Checking…' : 'Check now'}
        </button>
        <button className="panel-button panel-button-primary" disabled={busy} onClick={() => void confirmManually()} type="button">
          <CheckCircle2 size={14} aria-hidden="true" /> Paid — confirm
        </button>
      </div>
    </div>
  )
}

/** /admin/pos: in-store register for walk-in customers (cash or KHQR, printed receipt). */
export function AdminPosPage() {
  const products = useAsync(() => catalogApi.listProducts(), 'pos-products')
  const config = usePaymentsConfig()
  const today = useAsync(() => adminApi.salesReport({ from: todayKey(), to: todayKey(), group: 'day' }), 'pos-today')
  const searchRef = useRef<HTMLInputElement>(null)
  const ticketRef = useRef<HTMLElement>(null)

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [picking, setPicking] = useState<Product | null>(null)
  const [entries, setEntries] = useState<Entry[]>([])
  const [customerOpen, setCustomerOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [appliedCode, setAppliedCode] = useState('')
  const [method, setMethod] = useState<'cash' | 'khqr'>('cash')
  const [cash, setCash] = useState('')
  const [charging, setCharging] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<StoreOrder | null>(null)
  const [done, setDone] = useState<Done | null>(null)

  const items = useMemo(() => toItems(entries), [entries])
  const quoteKey = JSON.stringify([items, appliedCode])
  const priced = useAsync<CartQuote | null>(
    () => items.length ? adminApi.posQuote(items, appliedCode || undefined) : Promise.resolve(null),
    quoteKey,
  )
  const quote = priced.data
  const estimate = entries.reduce((sum, entry) => sum + (entry.option?.price ?? entry.product.price) * entry.qty, 0)
  const total = quote?.total ?? estimate
  const codeStatus = appliedCode ? quote?.code : undefined
  const codeProblem = codeStatus && codeStatus.status !== 'applied' ? ('message' in codeStatus ? codeStatus.message : 'Code not applied') : ''
  const cashValue = cash.trim() === '' ? undefined : Number(cash)
  const change = cashValue !== undefined && Number.isFinite(cashValue) ? Math.round((cashValue - total) * 100) / 100 : undefined
  const khrPerUsd = config?.methods.khqr.khrPerUsd
  const khrRounding = config?.methods.khqr.khrRounding ?? 100

  const catalog = products.data?.filter((product) => !product.sourceUrl) ?? []
  const categories = [...new Set(catalog.map((product) => product.category))]
  const shown = catalog.filter((product) => {
    const q = query.trim().toLowerCase()
    return (!category || product.category === category) &&
      (!q || product.name.toLowerCase().includes(q) || product.category.toLowerCase().includes(q) || product.id.includes(q))
  })

  // "/" jumps to search, like the rest of the admin panel.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function choose(product: Product) {
    if (product.availability === 'out_of_stock') return
    if (product.options?.length || needsPlayer(product)) setPicking(product)
    else add(product)
  }

  function add(product: Product, option?: ProductOption, playerId?: string) {
    const key = [product.id, option?.id ?? '', playerId ?? ''].join('|')
    setEntries((current) => current.some((entry) => entry.key === key)
      ? current.map((entry) => entry.key === key ? { ...entry, qty: entry.qty + 1 } : entry)
      : [...current, { key, product, option, playerId, qty: 1 }])
    setPicking(null)
    setError('')
  }

  function changeQty(key: string, delta: number) {
    setEntries((current) => current.flatMap((entry) => {
      if (entry.key !== key) return [entry]
      const qty = entry.qty + delta
      return qty > 0 ? [{ ...entry, qty: Math.min(qty, 50) }] : []
    }))
  }

  function reset() {
    setEntries([]); setName(''); setEmail(''); setCodeInput(''); setAppliedCode(''); setCash('')
    setError(''); setPending(null); setDone(null); setCustomerOpen(false); setMethod('cash')
    window.setTimeout(() => searchRef.current?.focus(), 0)
  }

  async function finish(order: StoreOrder, extra: { change?: number; cashReceived?: number } = {}) {
    const detail = await adminApi.order(order.id).catch(() => undefined)
    setPending(null)
    setDone({ order: detail?.order ?? order, lines: detail?.items ?? [], ...extra })
    today.reload()
  }

  async function charge(event: FormEvent) {
    event.preventDefault()
    if (!items.length || charging) return
    if (method === 'cash' && change !== undefined && change < 0) {
      setError(`Cash received is ${formatAmount(-change)} short.`)
      return
    }
    setCharging(true)
    setError('')
    try {
      const result = await adminApi.posSell({
        items,
        paymentMethod: method,
        ...(codeStatus?.status === 'applied' ? { promotionCode: appliedCode } : {}),
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(method === 'cash' && cashValue !== undefined ? { cashReceived: cashValue } : {}),
      })
      if (method === 'khqr') setPending(result.order)
      else await finish(result.order, { change: result.change, cashReceived: result.cashReceived })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The sale could not be completed')
    } finally {
      setCharging(false)
    }
  }

  async function cancelPending() {
    if (!pending) return
    await adminApi.updateOrderStatus(pending.id, 'Failed', 'Cancelled at the counter').catch(() => undefined)
    setPending(null)
    today.reload()
  }

  const todayCash = today.data?.paymentMethods.find((row) => row.method === 'cash')?.netSales ?? 0
  const unitPrice = (entry: Entry) => {
    const index = entries.slice(0, entries.indexOf(entry)).reduce((sum, item) => sum + item.qty, 0)
    return quote?.lines[index]?.unitPrice ?? entry.option?.price ?? entry.product.price
  }

  return (
    <div className="pos">
      <PanelHeader
        actions={
          <div className="pos-today" aria-label="Today at the counter">
            <span><small>Today</small><b>{formatAmount(today.data?.totals.netSales ?? 0)}</b></span>
            <span><small>Paid orders</small><b>{today.data?.totals.paidOrders ?? 0}</b></span>
            <span><small>Cash in drawer</small><b>{formatAmount(todayCash)}</b></span>
            <Link className="panel-button" to="/admin/reports?range=today">Day report</Link>
          </div>
        }
        description="Sell in the shop: pick products, take cash or KHQR, and print the receipt."
        title="Point of sale"
      />

      <div className="pos-layout">
        <section className="pos-catalog" aria-label="Products">
          <div className="pos-search">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search products"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && shown.length === 1) { event.preventDefault(); choose(shown[0]) }
              }}
              placeholder="Search products…  ( / )"
              ref={searchRef}
              value={query}
            />
            {query && <button aria-label="Clear search" onClick={() => setQuery('')} type="button"><X size={14} /></button>}
          </div>
          <div className="pos-categories" role="group" aria-label="Category">
            <button aria-pressed={!category} onClick={() => setCategory('')} type="button">All</button>
            {categories.map((item) => (
              <button aria-pressed={category === item} key={item} onClick={() => setCategory(item)} type="button">{item}</button>
            ))}
          </div>
          <PanelState error={products.error} hasData={Boolean(products.data)} loading={products.loading} onRetry={products.reload}>
            {shown.length ? (
              <ul className="pos-grid">
                {shown.map((product) => {
                  const out = product.availability === 'out_of_stock'
                  return (
                    <li key={product.id}>
                      <button className={out ? 'is-out' : undefined} disabled={out} onClick={() => choose(product)} type="button">
                        <img alt="" loading="lazy" src={product.image} />
                        {product.sale && <span className="pos-sale">Sale</span>}
                        <b>{product.name}</b>
                        <small>
                          {out ? <><PackageX size={12} aria-hidden="true" /> Out of stock</> : product.priceLabel ?? formatAmount(product.price)}
                          {product.availability === 'low_stock' && product.stockLeft !== undefined && ` · ${product.stockLeft} left`}
                        </small>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : <p className="panel-muted pos-empty">No products match “{query}”.</p>}
          </PanelState>
        </section>

        <aside className="pos-ticket" aria-label="Current sale" ref={ticketRef}>
          {done ? (
            <div className="pos-done">
              <CheckCircle2 size={40} aria-hidden="true" />
              <h2>Sale complete</h2>
              <p>Order #{done.order.id} · {formatAmount(done.order.total)} · {done.order.paymentMethod === 'cash' ? 'Cash' : 'KHQR'}</p>
              {done.change !== undefined && (
                <div className="pos-change"><span>Change due</span><b>{formatAmount(done.change)}</b></div>
              )}
              <div className="pos-done-actions">
                <ReceiptButton autoOpen className="panel-button" lines={done.lines} order={done.order} paper="thermal" />
                <button className="panel-button panel-button-primary" onClick={reset} type="button"><RotateCcw size={14} aria-hidden="true" /> New sale</button>
              </div>
              <Link className="panel-link" to={`/admin/orders/${done.order.id}`}>Open order &amp; deliver items</Link>
            </div>
          ) : pending ? (
            <KhqrStep onCancel={() => void cancelPending()} onPaid={(order) => void finish(order)} order={pending} />
          ) : (
            <form className="pos-ticket-form" onSubmit={(event) => void charge(event)}>
              <div className="pos-ticket-head">
                <h2><ShoppingBasket size={17} aria-hidden="true" /> Current sale</h2>
                {entries.length > 0 && <button className="panel-link" onClick={reset} type="button"><Trash2 size={13} aria-hidden="true" /> Clear</button>}
              </div>

              {entries.length ? (
                <ul className="pos-lines">
                  {entries.map((entry) => {
                    const price = unitPrice(entry)
                    const was = listPrice(entry.product, entry.option)
                    return (
                      <li key={entry.key}>
                        <div className="pos-line-text">
                          <b>{entry.product.name}</b>
                          {(entry.option || entry.playerId) && (
                            <small>{entry.option?.name}{entry.option && entry.playerId ? ' · ' : ''}{entry.playerId && `ID ${entry.playerId}`}</small>
                          )}
                        </div>
                        <div className="pos-qty">
                          <button aria-label={`One less ${entry.product.name}`} onClick={() => changeQty(entry.key, -1)} type="button"><Minus size={13} /></button>
                          <span>{entry.qty}</span>
                          <button aria-label={`One more ${entry.product.name}`} onClick={() => changeQty(entry.key, 1)} type="button"><Plus size={13} /></button>
                        </div>
                        <div className="pos-line-price">
                          <b>{formatAmount(price * entry.qty)}</b>
                          {was > price && <s>{formatAmount(was * entry.qty)}</s>}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="pos-ticket-empty">
                  <ShoppingBasket size={28} aria-hidden="true" />
                  <p>Tap a product to start a sale.</p>
                </div>
              )}

              <div className="pos-extras">
                <button aria-expanded={customerOpen} className="pos-extra-toggle" onClick={() => setCustomerOpen((open) => !open)} type="button">
                  <UserRound size={14} aria-hidden="true" /> {name.trim() || email.trim() || 'Walk-in customer'}
                  <small>{customerOpen ? 'Hide' : 'Add name / email'}</small>
                </button>
                {customerOpen && (
                  <div className="pos-customer">
                    <input aria-label="Customer name" className="panel-input" maxLength={100} onChange={(event) => setName(event.target.value)} placeholder="Name (optional)" value={name} />
                    <input aria-label="Customer email" className="panel-input" onChange={(event) => setEmail(event.target.value)} placeholder="Email (optional)" type="email" value={email} />
                    <small>If the email has an account, the order shows in their order history.</small>
                  </div>
                )}
                <div className="pos-code">
                  <Tag size={14} aria-hidden="true" />
                  {appliedCode && codeStatus?.status === 'applied' ? (
                    <span className="pos-code-applied">{appliedCode} applied
                      <button aria-label="Remove code" onClick={() => { setAppliedCode(''); setCodeInput('') }} type="button"><X size={13} /></button>
                    </span>
                  ) : (
                    <>
                      <input
                        aria-label="Promo code"
                        className="panel-input"
                        maxLength={30}
                        onChange={(event) => setCodeInput(event.target.value.toUpperCase())}
                        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); setAppliedCode(codeInput.trim()) } }}
                        placeholder="Promo code"
                        value={codeInput}
                      />
                      <button className="panel-button" disabled={!codeInput.trim()} onClick={() => setAppliedCode(codeInput.trim())} type="button">Apply</button>
                    </>
                  )}
                </div>
                {codeProblem && <p className="form-error" role="alert">{codeProblem}</p>}
              </div>

              <dl className="pos-totals">
                {quote && quote.saleSavings > 0 && <div><dt>Sale savings</dt><dd>−{formatAmount(quote.saleSavings)}</dd></div>}
                {quote?.discount && <div><dt>Discount{quote.discount.code ? ` · ${quote.discount.code}` : ''}</dt><dd>−{formatAmount(quote.discount.amount)}</dd></div>}
                <div className="pos-total">
                  <dt>Total</dt>
                  <dd>
                    {formatAmount(total)}
                    {khrPerUsd && total > 0 && <small>≈ ៛{(Math.round((total * khrPerUsd) / khrRounding) * khrRounding).toLocaleString('en-US')}</small>}
                  </dd>
                </div>
              </dl>

              <div className="pos-methods" role="group" aria-label="Payment method">
                <button aria-pressed={method === 'cash'} onClick={() => setMethod('cash')} type="button"><Banknote size={17} aria-hidden="true" /> Cash</button>
                <button aria-pressed={method === 'khqr'} onClick={() => setMethod('khqr')} type="button"><QrCode size={17} aria-hidden="true" /> KHQR</button>
              </div>

              {method === 'cash' && (
                <div className="pos-cash">
                  <label>
                    <span>Cash received (USD)</span>
                    <input className="panel-input" inputMode="decimal" min={0} onChange={(event) => setCash(event.target.value)} placeholder={total ? total.toFixed(2) : '0.00'} step={0.01} type="number" value={cash} />
                  </label>
                  {total > 0 && (
                    <div className="pos-cash-quick">
                      {cashSuggestions(total).map((value) => (
                        <button key={value} onClick={() => setCash(value.toFixed(2))} type="button">{value === Math.round(total * 100) / 100 ? 'Exact' : formatAmount(value)}</button>
                      ))}
                    </div>
                  )}
                  {change !== undefined && (
                    <p className={`pos-cash-change${change < 0 ? ' is-short' : ''}`}>
                      {change < 0 ? <>Short <b>{formatAmount(-change)}</b></> : <>Change <b>{formatAmount(change)}</b></>}
                    </p>
                  )}
                </div>
              )}

              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="pos-charge" disabled={!entries.length || charging || priced.loading || (change !== undefined && change < 0)} type="submit">
                {charging ? 'Charging…' : method === 'cash' ? `Charge ${formatAmount(total)} cash` : `Show KHQR · ${formatAmount(total)}`}
              </button>
            </form>
          )}
        </aside>
      </div>

      {/* Small screens: the ticket is below the grid, so keep the total in reach. */}
      {entries.length > 0 && !done && !pending && (
        <button className="pos-mobile-bar" onClick={() => ticketRef.current?.scrollIntoView({ behavior: 'smooth' })} type="button">
          <ShoppingBasket size={16} aria-hidden="true" />
          {entries.reduce((sum, entry) => sum + entry.qty, 0)} item{entries.reduce((sum, entry) => sum + entry.qty, 0) === 1 ? '' : 's'}
          <b>{formatAmount(total)}</b>
          <span>View sale</span>
        </button>
      )}
      {picking && <ProductPicker onAdd={(option, playerId) => add(picking, option, playerId)} onClose={() => setPicking(null)} product={picking} />}
    </div>
  )
}
