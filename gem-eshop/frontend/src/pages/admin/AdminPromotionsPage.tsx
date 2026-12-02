import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { BadgePercent, CalendarClock, Check, Copy, Pencil, Plus, Sparkles, Tag, Ticket, Trash2, Wand2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { adminApi, catalogApi } from '../../api'
import { FilterBar } from '../../components/panel/FilterBar'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { SummaryTiles } from '../../components/panel/SummaryTiles'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import type { Promotion, PromotionInput } from '../../types/admin'
import { formatAmount, formatDateTime } from '../../utils/format'

type Phase = 'live' | 'scheduled' | 'paused' | 'ended'

function phaseOf(promotion: Promotion, now: number): Phase {
  if (promotion.endsAt && new Date(promotion.endsAt).getTime() <= now) return 'ended'
  if (!promotion.isActive) return 'paused'
  if (new Date(promotion.startsAt).getTime() > now) return 'scheduled'
  return 'live'
}

const PHASE_BADGE: Record<Phase, { label: string; tone: 'good' | 'info' | 'neutral' | 'warning' }> = {
  live: { label: 'Live', tone: 'good' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  paused: { label: 'Paused', tone: 'warning' },
  ended: { label: 'Ended', tone: 'neutral' },
}

function discountText(promotion: Pick<Promotion, 'type' | 'value'>) {
  return promotion.type === 'percentage' ? `${promotion.value}% off` : `${formatAmount(promotion.value)} off`
}

function scopeText(promotion: Pick<Promotion, 'scope' | 'targets'>, productNames?: Map<string, string>) {
  if (promotion.scope === 'all') return 'Whole store'
  if (promotion.scope === 'category') return promotion.targets.join(', ') || 'No categories'
  if (promotion.targets.length === 1) return productNames?.get(promotion.targets[0]) ?? '1 product'
  return `${promotion.targets.length} products`
}

function conditionsText(promotion: Pick<Promotion, 'minOrderAmount' | 'maxUses' | 'maxUsesPerCustomer'>) {
  return [
    promotion.minOrderAmount && `Orders from ${formatAmount(promotion.minOrderAmount)}`,
    promotion.maxUsesPerCustomer && `${promotion.maxUsesPerCustomer}× per customer`,
    promotion.maxUses && `${promotion.maxUses} uses total`,
  ].filter(Boolean).join(' · ')
}

/** Where the discount shows up for the customer. */
function whereText(promotion: Pick<Promotion, 'kind' | 'minOrderAmount'>) {
  if (promotion.kind === 'code') return 'Entered at checkout'
  return promotion.minOrderAmount ? 'Applied at checkout' : 'Sale price in the store'
}

const FILTERS = ['q', 'phase'] as const

/** /admin/promotions: automatic sales and coupon codes. */
export function AdminPromotionsPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const { data, loading, error, reload, setData } = useAsync(() => adminApi.promotions(), 'promotions')
  const products = useAsync(() => catalogApi.listProducts(), 'promotion-products')
  const action = useAction()
  const [now] = useState(() => Date.now())
  const productNames = useMemo(() => new Map(products.data?.map((product) => [product.id, product.name])), [products.data])

  const all = data ?? []
  const counts = { live: 0, scheduled: 0, paused: 0, ended: 0 }
  for (const promotion of all) counts[phaseOf(promotion, now)] += 1
  const q = String(filters.q ?? '').trim().toLowerCase()
  const visible = all.filter((promotion) =>
    (!filters.phase || phaseOf(promotion, now) === filters.phase)
    && (!q || promotion.name.toLowerCase().includes(q) || promotion.code?.toLowerCase().includes(q)))
  const given = all.reduce((sum, promotion) => sum + promotion.discountGiven, 0)

  function replace(updated: Promotion) {
    setData(all.map((promotion) => promotion.id === updated.id ? updated : promotion))
  }

  async function toggle(promotion: Promotion) {
    const updated = await action.run(() => adminApi.setPromotionActive(promotion.id, !promotion.isActive))
    if (updated) replace(updated)
  }

  async function remove(promotion: Promotion) {
    if (!window.confirm(`Delete “${promotion.name}”? This cannot be undone.`)) return
    if (await action.run(() => adminApi.deletePromotion(promotion.id).then(() => true))) {
      setData(all.filter((item) => item.id !== promotion.id))
    }
  }

  const phaseTile = (phase: Phase) => ({ onClick: () => setFilters({ phase: filters.phase === phase ? '' : phase }), active: filters.phase === phase })

  return (
    <>
      <PanelHeader
        actions={<>
          <RefreshButton loading={loading} onRefresh={reload} />
          <Link className="panel-button panel-button-primary" to="/admin/promotions/new"><Plus size={15} aria-hidden="true" /> New promotion</Link>
        </>}
        description="Automatic sales lower prices in the store; coupon codes are entered at checkout. The server always recalculates prices."
        title="Promotions"
      />
      {data && (
        <SummaryTiles
          label="Promotions overview"
          tiles={[
            { key: 'live', label: 'Live now', value: counts.live, hint: 'Running for customers', icon: <Sparkles size={18} />, tone: 'green', ...phaseTile('live') },
            { key: 'scheduled', label: 'Scheduled', value: counts.scheduled, hint: 'Start later', icon: <CalendarClock size={18} />, tone: 'blue', ...phaseTile('scheduled') },
            { key: 'paused', label: 'Paused', value: counts.paused, hint: 'Switched off', icon: <Tag size={18} />, tone: 'amber', ...phaseTile('paused') },
            { key: 'given', label: 'Discount given', value: formatAmount(given), hint: 'On orders that did not fail', icon: <BadgePercent size={18} />, tone: 'violet' },
          ]}
        />
      )}
      <FilterBar
        noun="promotion"
        onChange={setFilters}
        search={{ placeholder: 'Search name or code' }}
        tabs={{ key: 'phase', label: 'Status', options: [
          { value: '', label: 'All', count: all.length },
          { value: 'live', label: 'Live', count: counts.live },
          { value: 'scheduled', label: 'Scheduled', count: counts.scheduled },
          { value: 'paused', label: 'Paused', count: counts.paused },
          { value: 'ended', label: 'Ended', count: counts.ended },
        ] }}
        total={visible.length}
        values={filters}
      />
      {action.error && <p className="form-error" role="alert">{action.error}</p>}
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        <section className="panel-card panel-card-flush">
          {visible.length ? (
            <div className="panel-table-wrap">
              <table className="panel-table">
                <thead>
                  <tr>
                    <th>Promotion</th><th>Discount</th><th>Applies to</th><th>Status</th><th className="num">Used</th><th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((promotion) => {
                    const phase = phaseOf(promotion, now)
                    return (
                      <tr key={promotion.id}>
                        <td>
                          <span className="promo-cell">
                            <span className={`promo-kind is-${promotion.kind}`} aria-hidden="true">
                              {promotion.kind === 'code' ? <Ticket size={16} /> : <Sparkles size={16} />}
                            </span>
                            <span className="promo-cell-text">
                              <Link className="panel-row-link" to={`/admin/promotions/${promotion.id}`}>{promotion.name}</Link>
                              <small>
                                {promotion.code ? <code className="promo-code">{promotion.code}</code> : 'Automatic'}
                                {' · '}{whereText(promotion)}
                              </small>
                            </span>
                          </span>
                        </td>
                        <td>
                          <b>{discountText(promotion)}</b>
                          {conditionsText(promotion) && <small>{conditionsText(promotion)}</small>}
                        </td>
                        <td>{scopeText(promotion, productNames)}</td>
                        <td>
                          <StatusBadge label={PHASE_BADGE[phase].label} status={phase} tone={PHASE_BADGE[phase].tone} />
                          <small>
                            {phase === 'scheduled' ? `Starts ${formatDateTime(promotion.startsAt)}`
                              : promotion.endsAt ? `${phase === 'ended' ? 'Ended' : 'Ends'} ${formatDateTime(promotion.endsAt)}` : 'No end date'}
                          </small>
                        </td>
                        <td className="num">
                          {promotion.uses.toLocaleString('en-US')}
                          {promotion.discountGiven > 0 && <small>{formatAmount(promotion.discountGiven)} off</small>}
                        </td>
                        <td className="panel-row-actions">
                          <label className="panel-switch promo-switch" title={promotion.isActive ? 'Pause' : 'Switch on'}>
                            <input
                              aria-label={`${promotion.isActive ? 'Pause' : 'Switch on'} ${promotion.name}`}
                              checked={promotion.isActive}
                              disabled={action.pending || phase === 'ended'}
                              onChange={() => void toggle(promotion)}
                              type="checkbox"
                            />
                            <span />
                          </label>
                          <Link aria-label={`Edit ${promotion.name}`} className="panel-icon-button" to={`/admin/promotions/${promotion.id}`}><Pencil size={15} /></Link>
                          <button
                            aria-label={`Delete ${promotion.name}`}
                            className="panel-icon-button"
                            disabled={action.pending || promotion.uses > 0}
                            onClick={() => void remove(promotion)}
                            title={promotion.uses > 0 ? 'Used on orders: pause it instead' : 'Delete'}
                            type="button"
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={<BadgePercent size={20} />} title={all.length ? 'No promotions match these filters' : 'No promotions yet'}>
              <Link className="panel-button panel-button-primary" to="/admin/promotions/new"><Plus size={15} aria-hidden="true" /> New promotion</Link>
            </EmptyState>
          )}
        </section>
      </PanelState>
    </>
  )
}

/** `<input type="datetime-local">` value in local time, and back to ISO. */
function toLocalInput(iso?: string) {
  if (!iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
const fromLocalInput = (value: string) => value ? new Date(value).toISOString() : null

function randomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return `GEM${Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')}`
}

type FormState = {
  name: string
  kind: PromotionInput['kind']
  code: string
  type: PromotionInput['type']
  value: string
  scope: PromotionInput['scope']
  targets: string[]
  minOrderAmount: string
  maxUses: string
  maxUsesPerCustomer: string
  isActive: boolean
  startsAt: string
  endsAt: string
}

function initialForm(promotion?: Promotion): FormState {
  return {
    name: promotion?.name ?? '',
    kind: promotion?.kind ?? 'automatic',
    code: promotion?.code ?? '',
    type: promotion?.type ?? 'percentage',
    value: promotion ? String(promotion.value) : '',
    scope: promotion?.scope ?? 'all',
    targets: promotion?.targets ?? [],
    minOrderAmount: promotion?.minOrderAmount ? String(promotion.minOrderAmount) : '',
    maxUses: promotion?.maxUses ? String(promotion.maxUses) : '',
    maxUsesPerCustomer: promotion?.maxUsesPerCustomer ? String(promotion.maxUsesPerCustomer) : '',
    isActive: promotion?.isActive ?? true,
    startsAt: toLocalInput(promotion?.startsAt),
    endsAt: toLocalInput(promotion?.endsAt),
  }
}

const numberOrNull = (value: string) => value.trim() === '' ? null : Number(value)

/** /admin/promotions/new and /admin/promotions/:promotionId */
export function AdminPromotionEditorPage() {
  const { promotionId } = useParams()
  const isNew = !promotionId || promotionId === 'new'
  const existing = useAsync(() => isNew ? Promise.resolve(undefined) : adminApi.promotion(promotionId!), promotionId ?? 'new')
  const promotion = existing.data

  return (
    <>
      <PanelHeader
        back={{ to: '/admin/promotions', label: 'Promotions' }}
        crumb={isNew ? 'New promotion' : promotion?.name ?? 'Promotion'}
        description={isNew ? 'Set up an automatic sale or a coupon code.' : promotion && `${promotion.uses} use${promotion.uses === 1 ? '' : 's'} · ${formatAmount(promotion.discountGiven)} discount given`}
        title={isNew ? 'New promotion' : promotion?.name ?? 'Promotion'}
      />
      <PanelState error={existing.error} hasData={isNew || Boolean(promotion)} loading={existing.loading} onRetry={existing.reload}>
        {(isNew || promotion) && <PromotionForm key={promotion?.updatedAt ?? 'new'} promotion={promotion} />}
      </PanelState>
    </>
  )
}

function PromotionForm({ promotion }: { promotion?: Promotion }) {
  const navigate = useNavigate()
  const [form, setForm] = useState(() => initialForm(promotion))
  const [productQuery, setProductQuery] = useState('')
  const [copied, setCopied] = useState(false)
  const { pending, error, run } = useAction()
  const categories = useAsync(() => adminApi.categories(), 'promotion-categories')
  const products = useAsync(() => catalogApi.listProducts(), 'promotion-products')
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }))

  const value = Number(form.value)
  const valid = form.value !== '' && value > 0
  const preview = valid ? discountText({ type: form.type, value }) : '—'
  const productList = products.data ?? []
  const productNames = new Map(productList.map((product) => [product.id, product.name]))
  const shownProducts = productList.filter((product) => {
    const q = productQuery.trim().toLowerCase()
    return !q || product.name.toLowerCase().includes(q) || product.category.toLowerCase().includes(q)
  }).slice(0, 60)

  function toggleTarget(target: string) {
    set('targets', form.targets.includes(target) ? form.targets.filter((item) => item !== target) : [...form.targets, target])
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const input: PromotionInput = {
      name: form.name.trim(),
      kind: form.kind,
      code: form.kind === 'code' ? form.code.trim().toUpperCase() : null,
      type: form.type,
      value,
      scope: form.scope,
      targets: form.scope === 'all' ? [] : form.targets,
      minOrderAmount: numberOrNull(form.minOrderAmount),
      maxUses: form.kind === 'code' ? numberOrNull(form.maxUses) : null,
      maxUsesPerCustomer: form.kind === 'code' ? numberOrNull(form.maxUsesPerCustomer) : null,
      isActive: form.isActive,
      startsAt: fromLocalInput(form.startsAt),
      endsAt: fromLocalInput(form.endsAt),
    }
    const saved = await run(() => promotion ? adminApi.updatePromotion(promotion.id, input) : adminApi.createPromotion(input))
    if (saved) navigate('/admin/promotions')
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(form.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard blocked */ }
  }

  const example = productList.find((product) =>
    product.price > 0 && (form.scope === 'all' || (form.scope === 'category' ? form.targets.includes(product.category) : form.targets.includes(product.id))))
  const basePrice = example ? example.compareAtPrice ?? example.price : undefined
  const salePrice = basePrice !== undefined && valid
    ? Math.max(0, form.type === 'percentage' ? Math.round(basePrice * (100 - value)) / 100 : basePrice - value)
    : undefined

  return (
    <form className="promo-editor" onSubmit={(event) => void save(event)}>
      <div className="promo-editor-main">
        <section className="panel-card">
          <h2>Type</h2>
          <div className="promo-choice-grid" role="radiogroup" aria-label="Promotion type">
            {([
              ['automatic', <Sparkles key="a" size={18} />, 'Automatic sale', 'No code needed. Prices drop in the store, or at checkout when you set a minimum order.'],
              ['code', <Ticket key="c" size={18} />, 'Coupon code', 'Customers type a code at checkout. Share it on Telegram, Facebook, etc.'],
            ] as const).map(([kind, icon, label, hint]) => (
              <label className={`promo-choice${form.kind === kind ? ' is-selected' : ''}`} key={kind}>
                <input checked={form.kind === kind} name="kind" onChange={() => set('kind', kind)} type="radio" value={kind} />
                <span className="promo-choice-icon" aria-hidden="true">{icon}</span>
                <span><b>{label}</b><small>{hint}</small></span>
              </label>
            ))}
          </div>
          <div className="panel-field-row">
            <label className="panel-field"><span>Name (shown to customers)</span>
              <input className="panel-input" maxLength={100} minLength={2} onChange={(event) => set('name', event.target.value)} placeholder="e.g. Weekend top-up sale" required value={form.name} />
            </label>
            {form.kind === 'code' && (
              <label className="panel-field"><span>Code</span>
                <span className="promo-code-input">
                  <input
                    className="panel-input"
                    maxLength={30}
                    onChange={(event) => set('code', event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                    pattern="[A-Z0-9_\-]{3,30}"
                    placeholder="e.g. NEWYEAR10"
                    required
                    title="3-30 letters, numbers, - or _"
                    value={form.code}
                  />
                  <button className="panel-icon-button" onClick={() => set('code', randomCode())} title="Generate a code" type="button"><Wand2 size={15} /></button>
                  <button className="panel-icon-button" disabled={!form.code} onClick={() => void copyCode()} title="Copy" type="button">{copied ? <Check size={15} /> : <Copy size={15} />}</button>
                </span>
              </label>
            )}
          </div>
        </section>

        <section className="panel-card">
          <h2>Discount</h2>
          <div className="panel-field-row">
            <label className="panel-field"><span>Discount type</span>
              <select className="panel-select" onChange={(event) => set('type', event.target.value as FormState['type'])} value={form.type}>
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed amount ($)</option>
              </select>
            </label>
            <label className="panel-field"><span>{form.type === 'percentage' ? 'Percent off' : 'Amount off (USD)'}</span>
              <span className={`promo-affix ${form.type === 'percentage' ? 'is-suffix' : 'is-prefix'}`} data-affix={form.type === 'percentage' ? '%' : '$'}>
                <input
                  className="panel-input"
                  inputMode="decimal"
                  max={form.type === 'percentage' ? 100 : undefined}
                  min={0.01}
                  onChange={(event) => set('value', event.target.value)}
                  required
                  step={0.01}
                  type="number"
                  value={form.value}
                />
              </span>
            </label>
          </div>
          <small className="panel-muted">
            {form.type === 'fixed'
              ? form.kind === 'automatic' && !form.minOrderAmount ? 'Taken off each product’s price.' : 'Taken off the eligible items once per order.'
              : 'Prices are rounded to the cent and never go below $0.'}
          </small>
        </section>

        <section className="panel-card">
          <h2>Applies to</h2>
          <div className="panel-segmented promo-scope" role="group" aria-label="Applies to">
            {([['all', 'Whole store'], ['category', 'Categories'], ['product', 'Products']] as const).map(([scope, label]) => (
              <button aria-pressed={form.scope === scope} key={scope} onClick={() => setForm((current) => ({ ...current, scope, targets: [] }))} type="button">{label}</button>
            ))}
          </div>
          {form.scope === 'category' && (
            <div className="promo-target-chips">
              {(categories.data ?? []).map((category) => (
                <label className={`promo-target-chip${form.targets.includes(category.name) ? ' is-on' : ''}`} key={category.name}>
                  <input checked={form.targets.includes(category.name)} onChange={() => toggleTarget(category.name)} type="checkbox" />
                  {category.name} <small>{category.products}</small>
                </label>
              ))}
            </div>
          )}
          {form.scope === 'product' && (
            <div className="promo-products">
              {form.targets.length > 0 && (
                <div className="promo-target-chips">
                  {form.targets.map((id) => (
                    <button className="promo-target-chip is-on" key={id} onClick={() => toggleTarget(id)} title="Remove" type="button">
                      {productNames.get(id) ?? id} ×
                    </button>
                  ))}
                </div>
              )}
              <input
                className="panel-input"
                onChange={(event) => setProductQuery(event.target.value)}
                // Enter here means "search", not "save the promotion".
                onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }}
                placeholder="Search products to add…"
                type="search"
                value={productQuery}
              />
              <ul className="promo-product-list">
                {shownProducts.map((product) => (
                  <li key={product.id}>
                    <label>
                      <input checked={form.targets.includes(product.id)} onChange={() => toggleTarget(product.id)} type="checkbox" />
                      <span><b>{product.name}</b><small>{product.category} · {formatAmount(product.compareAtPrice ?? product.price)}</small></span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="panel-card">
          <h2>Conditions</h2>
          <div className="panel-field-row">
            <label className="panel-field"><span>Minimum order (USD, optional)</span>
              <input className="panel-input" inputMode="decimal" min={0.01} onChange={(event) => set('minOrderAmount', event.target.value)} placeholder="No minimum" step={0.01} type="number" value={form.minOrderAmount} />
            </label>
            {form.kind === 'code' && (
              <>
                <label className="panel-field"><span>Total uses (optional)</span>
                  <input className="panel-input" min={1} onChange={(event) => set('maxUses', event.target.value)} placeholder="Unlimited" step={1} type="number" value={form.maxUses} />
                </label>
                <label className="panel-field"><span>Uses per customer (optional)</span>
                  <input className="panel-input" min={1} onChange={(event) => set('maxUsesPerCustomer', event.target.value)} placeholder="Unlimited" step={1} type="number" value={form.maxUsesPerCustomer} />
                </label>
              </>
            )}
          </div>
          {form.kind === 'automatic' && form.minOrderAmount && (
            <small className="panel-muted">With a minimum order, product prices stay the same and the discount is applied at checkout once the cart reaches the minimum.</small>
          )}
        </section>

        <section className="panel-card">
          <h2>Schedule</h2>
          <div className="panel-field-row">
            <label className="panel-field"><span>Starts</span>
              <input className="panel-input" onChange={(event) => set('startsAt', event.target.value)} type="datetime-local" value={form.startsAt} />
            </label>
            <label className="panel-field"><span>Ends (optional)</span>
              <input className="panel-input" min={form.startsAt || undefined} onChange={(event) => set('endsAt', event.target.value)} type="datetime-local" value={form.endsAt} />
            </label>
          </div>
          <small className="panel-muted">Leave “Starts” empty to start right away. Times are in your local time zone.</small>
          <label className="panel-switch promo-active">
            <input checked={form.isActive} onChange={(event) => set('isActive', event.target.checked)} type="checkbox" />
            <span><b>Active</b> — switch off to pause without deleting</span>
          </label>
        </section>
      </div>

      <aside className="promo-editor-side">
        <section className="panel-card promo-preview">
          <h2>Preview</h2>
          <div className="promo-preview-ticket">
            <span className="promo-preview-icon" aria-hidden="true">{form.kind === 'code' ? <Ticket size={18} /> : <Sparkles size={18} />}</span>
            <strong>{preview}</strong>
            <span>{form.name || 'Promotion name'}</span>
            {form.kind === 'code' && <code className="promo-code">{form.code || 'CODE'}</code>}
          </div>
          <ul className="promo-preview-facts">
            <li><span>Applies to</span><b>{scopeText({ scope: form.scope, targets: form.targets }, productNames)}</b></li>
            <li><span>Customers see it</span><b>{whereText({ kind: form.kind, minOrderAmount: numberOrNull(form.minOrderAmount) ?? undefined })}</b></li>
            {conditionsText({
              minOrderAmount: numberOrNull(form.minOrderAmount) ?? undefined,
              maxUses: form.kind === 'code' ? numberOrNull(form.maxUses) ?? undefined : undefined,
              maxUsesPerCustomer: form.kind === 'code' ? numberOrNull(form.maxUsesPerCustomer) ?? undefined : undefined,
            }) && <li><span>Conditions</span><b>{conditionsText({
              minOrderAmount: numberOrNull(form.minOrderAmount) ?? undefined,
              maxUses: form.kind === 'code' ? numberOrNull(form.maxUses) ?? undefined : undefined,
              maxUsesPerCustomer: form.kind === 'code' ? numberOrNull(form.maxUsesPerCustomer) ?? undefined : undefined,
            })}</b></li>}
            {example && salePrice !== undefined && form.kind === 'automatic' && !form.minOrderAmount && (
              <li className="promo-preview-example">
                <span>Example</span>
                <b>{example.name}: <s>{formatAmount(basePrice)}</s> {formatAmount(salePrice)}</b>
              </li>
            )}
          </ul>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="promo-editor-actions">
            <button className="panel-button panel-button-primary" disabled={pending} type="submit">{promotion ? 'Save changes' : 'Create promotion'}</button>
            <Link className="panel-button" to="/admin/promotions">Cancel</Link>
          </div>
        </section>
      </aside>
    </form>
  )
}
