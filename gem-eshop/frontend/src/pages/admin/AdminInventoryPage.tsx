import { useState } from 'react'
import type { FormEvent } from 'react'
import { AlertTriangle, Ban, Boxes, CircleSlash, Hash, Infinity as InfinityIcon, KeyRound, Minus, PackageX, Plus, Save } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { adminApi } from '../../api'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { FilterBar } from '../../components/panel/FilterBar'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { SortHeader } from '../../components/panel/SortHeader'
import { SummaryTiles } from '../../components/panel/SummaryTiles'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { StockBadge } from '../../components/panel/StockBadge'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import type { InventoryDetail, InventoryItem, StockMode } from '../../types/admin'
import { formatDateTime } from '../../utils/format'

const FILTERS = ['q', 'level', 'sort', 'pageSize'] as const
const PAGE_SIZE = 25

const MODE_LABELS: Record<StockMode, string> = {
  unlimited: 'Not tracked',
  count: 'Stock count',
  codes: 'Code pool',
}

const REASON_LABELS: Record<string, string> = {
  restock: 'Restocked',
  adjust: 'Adjusted',
  sale: 'Sold',
  release: 'Returned',
  codes_added: 'Codes added',
  code_voided: 'Code voided',
  mode: 'Tracking changed',
}

function TrackingIcon({ mode }: { mode: StockMode }) {
  const Icon = mode === 'codes' ? KeyRound : mode === 'count' ? Hash : InfinityIcon
  return <Icon size={13} aria-hidden="true" />
}

/** Small bar: full at 4× the alert level, with a tick where the alert level sits. */
function StockMeter({ stock, threshold }: { stock: number; threshold: number }) {
  const scale = Math.max(threshold * 4, 10)
  const fill = Math.max(0, Math.min(1, stock / scale))
  const tone = stock <= 0 ? 'out' : stock <= threshold ? 'low' : 'ok'
  return (
    <span className={`stock-meter is-${tone}`} aria-hidden="true">
      <i style={{ width: `${fill * 100}%` }} />
      {threshold > 0 && <b style={{ left: `${(threshold / scale) * 100}%` }} />}
    </span>
  )
}

/** /admin/inventory: every product's stock, low-stock first. */
export function AdminInventoryPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { q: filters.q, level: filters.level, sort: filters.sort, page: filters.page, pageSize: Number(filters.pageSize) || PAGE_SIZE }
  const sortProps = { sort: filters.sort, onSort: (sort: string) => setFilters({ sort }) }
  const { data, loading, error, reload } = useAsync(() => adminApi.inventory(query), JSON.stringify(query))
  const summary = data?.summary
  const level = (value: string) => ({ onClick: () => setFilters({ level: filters.level === value ? '' : value }), active: filters.level === value })

  return (
    <>
      <PanelHeader
        actions={<RefreshButton loading={loading} onRefresh={reload} />}
        description="Track stock per product. Stock is taken when an order is paid; code-pool products are delivered automatically."
        title="Inventory"
      />
      {summary && (
        <SummaryTiles
          label="Stock overview"
          tiles={[
            { key: 'tracked', label: 'Tracked products', value: summary.tracked, hint: 'Stock count or code pool', icon: <Boxes size={18} />, tone: 'blue', ...level('tracked') },
            { key: 'attention', label: 'Needs attention', value: summary.low + summary.out, hint: 'Low or out of stock', icon: <AlertTriangle size={18} />, tone: 'amber', alert: summary.low + summary.out > 0, ...level('attention') },
            { key: 'low', label: 'Running low', value: summary.low, hint: 'At or below the alert level', icon: <CircleSlash size={18} />, tone: 'amber', ...level('low') },
            { key: 'out', label: 'Out of stock', value: summary.out, hint: 'Cannot be ordered', icon: <PackageX size={18} />, tone: 'red', alert: summary.out > 0, ...level('out') },
          ]}
        />
      )}
      <FilterBar
        noun="product"
        onChange={setFilters}
        search={{ placeholder: 'Search product name or ID' }}
        selects={[{ key: 'level', label: 'Stock', allLabel: 'All', options: [
          { value: 'attention', label: 'Needs attention' },
          { value: 'low', label: 'Low stock' },
          { value: 'out', label: 'Out of stock' },
          { value: 'tracked', label: 'Tracked' },
          { value: 'unlimited', label: 'Not tracked' },
        ] }]}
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
                      <SortHeader field="name" first="asc" label="Product" {...sortProps} />
                      <th>Tracking</th>
                      <SortHeader field="stock" first="asc" label="Stock" {...sortProps} />
                      <SortHeader field="lowStockThreshold" label="Alert at" numeric {...sortProps} />
                      <SortHeader field="sold30d" label="Sold (30d)" numeric {...sortProps} />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <Link className="panel-row-link" to={`/admin/inventory/${item.id}`}>{item.name}</Link>
                          <small>{item.category}{item.isActive ? '' : ' · hidden'}</small>
                        </td>
                        <td><span className="tracking-tag"><TrackingIcon mode={item.stockMode} /> {MODE_LABELS[item.stockMode]}</span></td>
                        <td><StockBadge level={item.level} stock={item.stock} />{item.stockMode !== 'unlimited' && <StockMeter stock={item.stock} threshold={item.lowStockThreshold} />}</td>
                        <td className="num">{item.stockMode === 'unlimited' ? '—' : item.lowStockThreshold}</td>
                        <td className="num">{item.sold30d}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={<Boxes size={20} />} title="No products match these filters" />}
            <Pagination onPage={(page) => setFilters({ page })} onPageSize={(pageSize) => setFilters({ pageSize })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
    </>
  )
}

function TrackingForm({ item, onSaved }: { item: InventoryItem; onSaved: (detail: InventoryDetail) => void }) {
  const [mode, setMode] = useState<StockMode>(item.stockMode)
  const [threshold, setThreshold] = useState(String(item.lowStockThreshold))
  const { pending, error, run } = useAction()
  const changed = mode !== item.stockMode || Number(threshold) !== item.lowStockThreshold

  async function save(event: FormEvent) {
    event.preventDefault()
    if (mode === 'unlimited' && item.stockMode !== 'unlimited'
      && !window.confirm('Stop tracking stock? The product can then be ordered without limit.')) return
    const detail = await run(() => adminApi.configureStock(item.id, { stockMode: mode, lowStockThreshold: Number(threshold) }))
    if (detail) onSaved(detail)
  }

  return (
    <form className="panel-form" onSubmit={(event) => void save(event)}>
      <fieldset className="panel-radio-group">
        <legend>How stock is counted</legend>
        {(Object.keys(MODE_LABELS) as StockMode[]).map((value) => (
          <label key={value}>
            <input checked={mode === value} name="stockMode" onChange={() => setMode(value)} type="radio" value={value} />
            <span>
              <b>{MODE_LABELS[value]}</b>
              <small>{value === 'unlimited' ? 'Always available (top-ups, made-to-order).'
                : value === 'count' ? 'You set the quantity; each paid unit is subtracted.'
                  : 'Upload codes or keys; each paid item gets one automatically.'}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {mode !== 'unlimited' && (
        <label className="panel-field">
          <span>Low-stock alert at</span>
          <input className="panel-input" min={0} onChange={(event) => setThreshold(event.target.value)} required type="number" value={threshold} />
        </label>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="panel-button panel-button-primary" disabled={pending || !changed} type="submit"><Save size={14} aria-hidden="true" /> Save tracking</button>
    </form>
  )
}

function AdjustForm({ item, onSaved }: { item: InventoryItem; onSaved: (detail: InventoryDetail) => void }) {
  const [mode, setMode] = useState<'add' | 'remove' | 'set'>('add')
  const [quantity, setQuantity] = useState('')
  const [note, setNote] = useState('')
  const { pending, error, run } = useAction()
  const amount = Number(quantity)
  const preview = !quantity ? undefined : mode === 'set' ? amount : mode === 'add' ? item.stock + amount : item.stock - amount

  async function save(event: FormEvent) {
    event.preventDefault()
    const detail = await run(() => adminApi.adjustStock(item.id, { mode, quantity: amount, note: note.trim() || undefined }))
    if (detail) {
      onSaved(detail)
      setQuantity('')
      setNote('')
    }
  }

  return (
    <form className="panel-form" onSubmit={(event) => void save(event)}>
      <div className="panel-segmented" role="group" aria-label="Adjustment type">
        <button aria-pressed={mode === 'add'} onClick={() => setMode('add')} type="button"><Plus size={14} aria-hidden="true" /> Add</button>
        <button aria-pressed={mode === 'remove'} onClick={() => setMode('remove')} type="button"><Minus size={14} aria-hidden="true" /> Remove</button>
        <button aria-pressed={mode === 'set'} onClick={() => setMode('set')} type="button">Set to</button>
      </div>
      <label className="panel-field">
        <span>Quantity</span>
        <input className="panel-input" max={1_000_000} min={mode === 'set' ? 0 : 1} onChange={(event) => setQuantity(event.target.value)} required type="number" value={quantity} />
      </label>
      <label className="panel-field">
        <span>Reason (optional)</span>
        <input className="panel-input" maxLength={300} onChange={(event) => setNote(event.target.value)} placeholder="e.g. New supplier batch, damaged cards" value={note} />
      </label>
      {preview !== undefined && <p className="panel-muted">Stock: {item.stock} → <b>{preview}</b></p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="panel-button panel-button-primary" disabled={pending || !quantity || (preview ?? 0) < 0} type="submit">Update stock</button>
    </form>
  )
}

function AddCodesForm({ item, onSaved }: { item: InventoryItem; onSaved: (detail: InventoryDetail) => void }) {
  const [codes, setCodes] = useState('')
  const [notice, setNotice] = useState('')
  const { pending, error, run } = useAction()
  const count = new Set(codes.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)).size

  async function save(event: FormEvent) {
    event.preventDefault()
    setNotice('')
    const result = await run(() => adminApi.addCodes(item.id, codes))
    if (result) {
      onSaved(result.detail)
      setCodes('')
      setNotice(`${result.added} added${result.duplicates ? `, ${result.duplicates} skipped (already in the pool)` : ''}.`)
    }
  }

  return (
    <form className="panel-form" onSubmit={(event) => void save(event)}>
      <label className="panel-field">
        <span>Codes or keys: one per line</span>
        <textarea className="panel-input panel-mono" onChange={(event) => { setCodes(event.target.value); setNotice('') }} placeholder={'XXXX-XXXX-XXXX\nYYYY-YYYY-YYYY'} rows={6} value={codes} />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      <button className="panel-button panel-button-primary" disabled={pending || !count} type="submit">
        <KeyRound size={14} aria-hidden="true" /> Add {count || ''} code{count === 1 ? '' : 's'}
      </button>
    </form>
  )
}

/** /admin/inventory/:productId: tracking settings, adjustments, code pool and history. */
export function AdminInventoryDetailPage() {
  const { productId = '' } = useParams()
  const { data, loading, error, reload, setData } = useAsync(() => adminApi.inventoryDetail(productId), productId)
  const voiding = useAction()
  const item = data?.item

  async function voidCode(codeId: string, preview: string) {
    if (!window.confirm(`Void code ${preview}? It will never be delivered.`)) return
    const detail = await voiding.run(() => adminApi.voidCode(productId, codeId))
    if (detail) setData(detail)
  }

  return (
    <>
      <PanelHeader
        back={{ to: '/admin/inventory', label: 'Inventory' }}
        description={item ? `${item.category} · ${MODE_LABELS[item.stockMode]}${item.isActive ? '' : ' · hidden from the store'}` : undefined}
        title={item ? <>{item.name} <StockBadge level={item.level} stock={item.stock} /></> : 'Inventory'}
      />
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && item && (
          <div className="panel-detail">
            <div className="panel-detail-main">
              {item.stockMode === 'codes' && (
                <section className="panel-card panel-card-flush">
                  <div className="panel-card-head panel-card-head-padded">
                    <h2>Code pool</h2>
                    <span className="panel-muted">
                      {data.codeCounts.available ?? 0} available · {data.codeCounts.delivered ?? 0} delivered · {data.codeCounts.void ?? 0} void
                    </span>
                  </div>
                  {data.codes.length ? (
                    <div className="panel-table-wrap">
                      <table className="panel-table panel-table-compact">
                        <thead><tr><th>Code</th><th>Status</th><th>Order</th><th aria-label="Actions" /></tr></thead>
                        <tbody>
                          {data.codes.map((code) => (
                            <tr key={code.id}>
                              <td><span className="panel-mono">{code.preview}</span><small>Added {formatDateTime(code.createdAt)}</small></td>
                              <td><StatusBadge label={code.status === 'available' ? 'Available' : code.status === 'delivered' ? 'Delivered' : 'Void'} status={code.status} tone={code.status === 'available' ? 'good' : code.status === 'delivered' ? 'info' : 'neutral'} /></td>
                              <td>{code.orderId ? <Link className="panel-link" to={`/admin/orders/${code.orderId}`}>#{code.orderId}</Link> : '—'}</td>
                              <td className="num">
                                {code.status === 'available' && (
                                  <button className="panel-button panel-button-small" disabled={voiding.pending} onClick={() => void voidCode(code.id, code.preview)} type="button">
                                    <Ban size={13} aria-hidden="true" /> Void
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <EmptyState icon={<KeyRound size={20} />} title="No codes yet: add some on the right" />}
                  {voiding.error && <p className="form-error panel-card-pad" role="alert">{voiding.error}</p>}
                </section>
              )}
              <section className="panel-card panel-card-flush">
                <div className="panel-card-head panel-card-head-padded"><h2>Stock history</h2></div>
                {data.movements.length ? (
                  <div className="panel-table-wrap">
                    <table className="panel-table panel-table-compact">
                      <thead><tr><th>Event</th><th className="num">Change</th><th className="num">Stock after</th></tr></thead>
                      <tbody>
                        {data.movements.map((movement) => (
                          <tr key={movement.id}>
                            <td>
                              <b>{REASON_LABELS[movement.reason] ?? movement.reason}</b>
                              <small>{formatDateTime(movement.createdAt)} · {movement.actorName ?? (movement.orderId ? 'Checkout' : 'System')}</small>
                              {movement.orderId && <small><Link className="panel-link" to={`/admin/orders/${movement.orderId}`}>Order #{movement.orderId}</Link></small>}
                              {movement.note && <small>{movement.note}</small>}
                            </td>
                            <td className={`num stock-delta ${movement.delta > 0 ? 'is-up' : 'is-down'}`}>{movement.delta > 0 ? `+${movement.delta}` : movement.delta}</td>
                            <td className="num">{movement.stockAfter}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <EmptyState title="No stock changes yet" />}
              </section>
            </div>
            <aside className="panel-detail-side">
              <section className="panel-card">
                <h2>Tracking</h2>
                <TrackingForm item={item} key={`${item.stockMode}:${item.lowStockThreshold}`} onSaved={setData} />
              </section>
              {item.stockMode === 'count' && (
                <section className="panel-card">
                  <h2>Adjust stock</h2>
                  <AdjustForm item={item} onSaved={setData} />
                </section>
              )}
              {item.stockMode === 'codes' && (
                <section className="panel-card">
                  <h2>Add codes</h2>
                  <AddCodesForm item={item} onSaved={setData} />
                  <p className="panel-hint">Paid orders receive the oldest available code instantly. If the pool runs out, items wait in Fulfillment.</p>
                </section>
              )}
              <section className="panel-card">
                <h2>Product</h2>
                <p className="panel-muted">Price, text and visibility are edited on the product.</p>
                <Link className="panel-button" to={`/admin/products?q=${encodeURIComponent(item.id)}`}>Open in Products</Link>
              </section>
            </aside>
          </div>
        )}
      </PanelState>
    </>
  )
}
