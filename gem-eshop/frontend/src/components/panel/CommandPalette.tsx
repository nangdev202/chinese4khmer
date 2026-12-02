import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { LifeBuoy, Package, Search, ShoppingCart, User } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { adminApi } from '../../api'
import type { AdminSearchResults } from '../../types/admin'
import { formatAmount } from '../../utils/format'

type Result = { key: string; to: string; title: string; detail: string; group: string; icon: typeof Search }

function flatten(results: AdminSearchResults): Result[] {
  return [
    ...results.orders.map((o) => ({ key: `o${o.id}`, to: `/admin/orders/${o.id}`, title: `Order #${o.id} · ${formatAmount(o.total)}`, detail: `${o.name} · ${o.email} · ${o.status}`, group: 'Orders', icon: ShoppingCart })),
    ...results.customers.map((c) => ({ key: `c${c.id}`, to: `/admin/customers/${c.id}`, title: c.name, detail: `${c.email}${c.isAdmin ? ' · admin' : ''}${c.status === 'suspended' ? ' · suspended' : ''}`, group: 'Customers', icon: User })),
    ...results.products.map((p) => ({ key: `p${p.id}`, to: `/admin/products?q=${encodeURIComponent(p.id)}`, title: p.name, detail: `${p.category} · ${formatAmount(p.price)}${p.isActive ? '' : ' · hidden'}`, group: 'Products', icon: Package })),
    ...results.tickets.map((t) => ({ key: `t${t.id}`, to: `/admin/support/${t.id}`, title: `#${t.id} ${t.subject}`, detail: `${t.email} · ${t.status}`, group: 'Support', icon: LifeBuoy })),
  ]
}

/** ⌘K / Ctrl+K search across orders, customers, products and tickets. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<AdminSearchResults>()
  const [active, setActive] = useState(0)
  const [error, setError] = useState('')
  const items = useMemo(() => (results ? flatten(results) : []), [results])

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 0)
  }, [open])

  useEffect(() => {
    const q = query.trim()
    if (!open || !q) return
    let current = true
    const timer = window.setTimeout(() => {
      adminApi.search(q)
        .then((found) => { if (current) { setResults(found); setActive(0); setError('') } })
        .catch((searchError: unknown) => { if (current) setError(searchError instanceof Error ? searchError.message : 'Search failed') })
    }, 200)
    return () => { current = false; window.clearTimeout(timer) }
  }, [open, query])

  function go(item?: Result) {
    if (!item) return
    navigate(item.to)
    setQuery('')
    setResults(undefined)
    onClose()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') onClose()
    else if (event.key === 'ArrowDown') { event.preventDefault(); setActive((index) => Math.min(items.length - 1, index + 1)) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((index) => Math.max(0, index - 1)) }
    else if (event.key === 'Enter') { event.preventDefault(); go(items[active]) }
  }

  if (!open) return null
  const showResults = query.trim() && results

  return (
    <div className="palette-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }} role="presentation">
      <div aria-label="Search the admin panel" aria-modal="true" className="palette" role="dialog">
        <label className="palette-input">
          <Search size={18} aria-hidden="true" />
          <input
            aria-activedescendant={items[active] ? `palette-${items[active].key}` : undefined}
            aria-controls="palette-results"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search orders, customers, products, tickets…"
            ref={inputRef}
            role="combobox"
            aria-expanded={items.length > 0}
            value={query}
          />
          <kbd>Esc</kbd>
        </label>
        {error && <p className="form-error palette-message" role="alert">{error}</p>}
        {showResults && (items.length ? (
          <ul className="palette-results" id="palette-results" role="listbox">
            {items.map((item, index) => {
              const Icon = item.icon
              const firstOfGroup = index === 0 || items[index - 1].group !== item.group
              return (
                <li key={item.key} role="presentation">
                  {firstOfGroup && <span className="palette-group">{item.group}</span>}
                  <button
                    aria-selected={index === active}
                    className={index === active ? 'is-active' : ''}
                    id={`palette-${item.key}`}
                    onClick={() => go(item)}
                    onMouseEnter={() => setActive(index)}
                    role="option"
                    type="button"
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span><b>{item.title}</b><small>{item.detail}</small></span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : <p className="palette-message">No matches for “{query.trim()}”.</p>)}
        {!query.trim() && <p className="palette-message">Type an order number, email, name, product or ticket subject. Use ↑ ↓ and Enter.</p>}
      </div>
    </div>
  )
}
