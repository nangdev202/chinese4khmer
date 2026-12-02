import { useState } from 'react'
import type { FormEvent } from 'react'
import { Eye, EyeOff, Package, Pencil, Plus, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { adminApi } from '../../api'
import { Pagination } from '../../components/panel/Pagination'
import { PanelHeader } from '../../components/panel/PanelHeader'
import { EmptyState, PanelState } from '../../components/panel/PanelState'
import { FilterBar } from '../../components/panel/FilterBar'
import { RefreshButton } from '../../components/panel/RefreshButton'
import { SortHeader } from '../../components/panel/SortHeader'
import { StatusBadge } from '../../components/panel/StatusBadge'
import { StockBadge } from '../../components/panel/StockBadge'
import { useAction, useAsync } from '../../hooks/useAsync'
import { useSearchFilters } from '../../hooks/useSearchFilters'
import type { AdminProduct, ProductInput } from '../../types/admin'
import { formatAmount } from '../../utils/format'

const FILTERS = ['q', 'category', 'status', 'sort', 'pageSize'] as const
const PAGE_SIZE = 25

const emptyProduct: ProductInput = {
  id: '',
  name: '',
  category: '',
  price: 0,
  priceLabel: '',
  badge: '',
  art: 'art-game-key',
  image: '/images/products/',
  symbol: '',
  detail: '',
  sourceUrl: '',
  isActive: true,
}

function slugify(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100)
}

/** Slide-over form to create or edit a product. */
function ProductEditor({ product, categories, artIds, onClose, onSaved }: {
  product?: AdminProduct
  categories: string[]
  artIds: string[]
  onClose: () => void
  onSaved: (product: AdminProduct) => void
}) {
  const creating = !product
  const [form, setForm] = useState<ProductInput>(() => product
    ? { ...product, badge: product.badge ?? '', sourceUrl: product.sourceUrl ?? '' }
    : { ...emptyProduct, category: categories[0] ?? '' })
  const [idEdited, setIdEdited] = useState(false)
  const [newCategory, setNewCategory] = useState<string | null>(categories.length ? null : '')
  const { pending, error, run } = useAction()

  function set<K extends keyof ProductInput>(key: K, value: ProductInput[K]) {
    setForm((current) => {
      const next = { ...current, [key]: value }
      // Suggest an ID and price label from the name/price while creating.
      if (creating && key === 'name' && !idEdited) next.id = slugify(String(value))
      if (key === 'price' && (!current.priceLabel || current.priceLabel === `$${current.price.toFixed(2)}`)) {
        next.priceLabel = `$${Number(value).toFixed(2)}`
      }
      return next
    })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const saved = await run(async () => {
      const category = newCategory?.trim()
      if (category) {
        if (!categories.includes(category)) await adminApi.createCategory(category)
      }
      const input = category ? { ...form, category } : form
      if (creating) return adminApi.createProduct(input)
      const { id: _id, ...changes } = input
      return adminApi.updateProduct(product.id, changes)
    })
    if (saved) onSaved(saved)
  }

  return (
    <div className="panel-drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }} role="presentation">
      <form aria-label={creating ? 'New product' : `Edit ${product.name}`} className="panel-drawer" onSubmit={(event) => void submit(event)} role="dialog">
        <div className="panel-drawer-head">
          <h2>{creating ? 'New product' : 'Edit product'}</h2>
          <button aria-label="Close" className="panel-icon-button" onClick={onClose} type="button"><X size={18} /></button>
        </div>
        <div className="panel-drawer-body">
          {!creating && product.managedBy === 'seed' && (
            <p className="panel-hint">Saving takes this product over from the catalog seed (src/data/catalog.ts), so restarts no longer overwrite your changes.</p>
          )}
          {creating && <p className="panel-hint">New products are not stock-tracked. After creating, set a stock count or upload codes in Inventory.</p>}
          <label className="panel-field"><span>Name</span>
            <input className="panel-input" maxLength={255} onChange={(event) => set('name', event.target.value)} required value={form.name} />
          </label>
          <label className="panel-field"><span>Product ID {creating ? '(used in the URL)' : ''}</span>
            <input
              className="panel-input panel-mono"
              disabled={!creating}
              onChange={(event) => { setIdEdited(true); set('id', slugify(event.target.value)) }}
              pattern="[a-z0-9][a-z0-9-]{1,99}"
              required
              value={form.id}
            />
          </label>
          <div className="panel-field-row">
            <label className="panel-field"><span>Category</span>
              {newCategory === null ? (
                <select
                  className="panel-select"
                  onChange={(event) => (event.target.value === '__new' ? setNewCategory('') : set('category', event.target.value))}
                  required
                  value={form.category}
                >
                  {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                  <option value="__new">+ New category…</option>
                </select>
              ) : (
                <span className="panel-inline-field">
                  <input aria-label="New category name" autoFocus className="panel-input" maxLength={50} minLength={2} onChange={(event) => setNewCategory(event.target.value)} placeholder="New category name" required value={newCategory} />
                  {categories.length > 0 && <button className="panel-button panel-button-small" onClick={() => setNewCategory(null)} type="button">Cancel</button>}
                </span>
              )}
            </label>
            <label className="panel-field"><span>Price (USD)</span>
              <input className="panel-input" min={0} onChange={(event) => set('price', Number(event.target.value))} required step="0.01" type="number" value={form.price} />
            </label>
          </div>
          <div className="panel-field-row">
            <label className="panel-field"><span>Price label</span>
              <input className="panel-input" maxLength={100} onChange={(event) => set('priceLabel', event.target.value)} placeholder="$4.99 or From $1.50" required value={form.priceLabel} />
            </label>
            <label className="panel-field"><span>Badge (optional)</span>
              <input className="panel-input" maxLength={100} onChange={(event) => set('badge', event.target.value)} placeholder="Best seller" value={form.badge ?? ''} />
            </label>
          </div>
          <label className="panel-field"><span>Description</span>
            <textarea className="panel-input" maxLength={5000} onChange={(event) => set('detail', event.target.value)} required rows={4} value={form.detail} />
          </label>
          <div className="panel-field-row">
            <label className="panel-field"><span>Image path or URL</span>
              <input className="panel-input panel-mono" onChange={(event) => set('image', event.target.value)} required value={form.image} />
            </label>
            <label className="panel-field"><span>Symbol</span>
              <input className="panel-input" maxLength={32} onChange={(event) => set('symbol', event.target.value)} placeholder="ML" required value={form.symbol} />
            </label>
          </div>
          <label className="panel-field"><span>Artwork style</span>
            <input className="panel-input panel-mono" list="product-art-ids" onChange={(event) => set('art', event.target.value)} pattern="art-[a-z0-9-]+" required value={form.art} />
            <datalist id="product-art-ids">{artIds.map((art) => <option key={art} value={art} />)}</datalist>
          </label>
          <label className="panel-field"><span>External source URL (optional; listing only, not purchasable)</span>
            <input className="panel-input" onChange={(event) => set('sourceUrl', event.target.value)} placeholder="https://" type="url" value={form.sourceUrl ?? ''} />
          </label>
          <label className="panel-check">
            <input checked={form.isActive} onChange={(event) => set('isActive', event.target.checked)} type="checkbox" />
            <span>Visible in the store</span>
          </label>
          {form.image && (
            <div className="panel-image-preview"><img alt="" src={form.image} /></div>
          )}
        </div>
        <div className="panel-drawer-foot">
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="panel-button" onClick={onClose} type="button">Cancel</button>
          <button className="panel-button panel-button-primary" disabled={pending} type="submit">{creating ? 'Create product' : 'Save changes'}</button>
        </div>
      </form>
    </div>
  )
}

export function AdminProductsPage() {
  const [filters, setFilters] = useSearchFilters(FILTERS)
  const query = { q: filters.q, category: filters.category, status: filters.status, sort: filters.sort, page: filters.page, pageSize: Number(filters.pageSize) || PAGE_SIZE }
  const sortProps = { sort: filters.sort, onSort: (sort: string) => setFilters({ sort }) }
  const { data, loading, error, reload } = useAsync(() => adminApi.products(query), JSON.stringify(query))
  const categories = useAsync(() => adminApi.categories(), 'categories')
  const [editing, setEditing] = useState<AdminProduct | 'new' | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const toggle = useAction()
  const categoryNames = categories.data?.map((category) => category.name) ?? []
  const artIds = [...new Set(data?.items.map((product) => product.art) ?? [])].sort()

  async function toggleVisibility(product: AdminProduct) {
    if (await toggle.run(() => adminApi.updateProduct(product.id, { isActive: !product.isActive }))) reload()
  }

  async function setSelectedVisible(isActive: boolean) {
    const ids = [...selected]
    if (!isActive && !window.confirm(`Hide ${ids.length} product${ids.length === 1 ? '' : 's'} from the store?`)) return
    if (await toggle.run(() => adminApi.setProductsActive(ids, isActive))) {
      setSelected(new Set())
      reload()
    }
  }

  function select(id: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const pageIds = data?.items.map((product) => product.id) ?? []
  const allOnPage = pageIds.length > 0 && pageIds.every((productId) => selected.has(productId))

  return (
    <>
      <PanelHeader
        actions={(
          <>
            <RefreshButton loading={loading} onRefresh={reload} />
            <button className="panel-button panel-button-primary" disabled={!categoryNames.length} onClick={() => setEditing('new')} type="button"><Plus size={15} aria-hidden="true" /> New product</button>
          </>
        )}
        description="Prices, descriptions and visibility. Hidden products stay on past orders."
        title="Products"
      />
      <FilterBar
        noun="product"
        onChange={setFilters}
        search={{ placeholder: 'Search name or ID' }}
        selects={[
          { key: 'category', label: 'Category', allLabel: 'All', options: categories.data?.map((category) => ({ value: category.name, label: `${category.name} (${category.products})` })) ?? [] },
          { key: 'status', label: 'Visibility', allLabel: 'Any', options: [{ value: 'active', label: 'Visible' }, { value: 'hidden', label: 'Hidden' }] },
        ]}
        total={data?.total}
        values={filters}
      />
      {selected.size > 0 && (
        <div className="panel-bulk-bar" role="region" aria-label="Bulk actions">
          <b>{selected.size} selected</b>
          <button className="panel-button panel-button-small" disabled={toggle.pending} onClick={() => void setSelectedVisible(true)} type="button"><Eye size={13} aria-hidden="true" /> Show in store</button>
          <button className="panel-button panel-button-small" disabled={toggle.pending} onClick={() => void setSelectedVisible(false)} type="button"><EyeOff size={13} aria-hidden="true" /> Hide</button>
          <button className="panel-button panel-button-small" onClick={() => setSelected(new Set())} type="button">Clear</button>
        </div>
      )}
      {toggle.error && <p className="form-error" role="alert">{toggle.error}</p>}
      <PanelState error={error} hasData={Boolean(data)} loading={loading} onRetry={reload}>
        {data && (
          <section className={`panel-card panel-card-flush${loading ? ' is-refreshing' : ''}`}>
            {data.items.length ? (
              <div className="panel-table-wrap">
                <table className="panel-table">
                  <thead>
                    <tr>
                      <th className="panel-check-cell">
                        <input
                          aria-label="Select all on this page"
                          checked={allOnPage}
                          onChange={(event) => pageIds.forEach((productId) => select(productId, event.target.checked))}
                          type="checkbox"
                        />
                      </th>
                      <SortHeader field="name" first="asc" label="Product" {...sortProps} />
                      <SortHeader field="category" first="asc" label="Category" {...sortProps} />
                      <SortHeader field="price" label="Price" numeric {...sortProps} />
                      <SortHeader field="stock" first="asc" label="Stock" {...sortProps} />
                      <SortHeader field="sold" label="Sold" numeric {...sortProps} />
                      <th>Visibility</th><th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((product) => (
                      <tr className={selected.has(product.id) ? 'is-selected' : undefined} key={product.id}>
                        <td className="panel-check-cell">
                          <input aria-label={`Select ${product.name}`} checked={selected.has(product.id)} onChange={(event) => select(product.id, event.target.checked)} type="checkbox" />
                        </td>
                        <td>
                          <div className="panel-product-cell">
                            <img alt="" loading="lazy" src={product.image} />
                            <span><b>{product.name}</b><small className="panel-mono">{product.id}{product.managedBy === 'admin' ? ' · edited' : ''}</small></span>
                          </div>
                        </td>
                        <td>{product.category}</td>
                        <td className="num">{formatAmount(product.price)}<small>{product.priceLabel}</small></td>
                        <td><Link className="panel-plain-link" title="Manage stock" to={`/admin/inventory/${product.id}`}><StockBadge level={product.stockLevel} stock={product.stock} /></Link></td>
                        <td className="num">{product.sold}</td>
                        <td>
                          {product.sourceUrl
                            ? <StatusBadge label="Listing" status="listing" tone="info" />
                            : <StatusBadge label={product.isActive ? 'Visible' : 'Hidden'} status={product.isActive ? 'Paid' : 'Closed'} />}
                        </td>
                        <td className="panel-row-actions">
                          <button aria-label={product.isActive ? `Hide ${product.name}` : `Show ${product.name}`} className="panel-icon-button" disabled={toggle.pending} onClick={() => void toggleVisibility(product)} title={product.isActive ? 'Hide' : 'Show'} type="button">
                            {product.isActive ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                          <button aria-label={`Edit ${product.name}`} className="panel-icon-button" onClick={() => setEditing(product)} title="Edit" type="button">
                            <Pencil size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={<Package size={20} />} title="No products match these filters" />}
            <Pagination onPage={(page) => setFilters({ page })} onPageSize={(pageSize) => setFilters({ pageSize })} page={data.page} pageSize={data.pageSize} total={data.total} />
          </section>
        )}
      </PanelState>
      {editing && (
        <ProductEditor
          artIds={artIds}
          categories={categoryNames}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); categories.reload() }}
          product={editing === 'new' ? undefined : editing}
        />
      )}
    </>
  )
}
