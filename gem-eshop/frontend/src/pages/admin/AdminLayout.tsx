import { useEffect, useState } from 'react'
import { Activity, BadgePercent, BarChart3, Boxes, Calculator, CreditCard, FileBarChart, LifeBuoy, LogOut, Package, PackageCheck, Search, Settings, ShoppingCart, Store, Users, Warehouse } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { adminApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { CommandPalette } from '../../components/panel/CommandPalette'
import { PanelLayout } from '../../components/panel/PanelLayout'
import { ShortcutsDialog } from '../../components/panel/ShortcutsDialog'
import { GO_TO } from '../../components/panel/shortcuts'
import { PageLoading } from '../../components/ui/PageLoading'

/** /admin/*: administrator panel. Visitors see a sign-in prompt, customers a 403 notice. */
export function AdminLayout() {
  const { customer, sessionChecked, logout } = useSession()
  const location = useLocation()
  const [badges, setBadges] = useState({ tickets: 0, deliveries: 0, stock: 0 })
  const [searchOpen, setSearchOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const navigate = useNavigate()
  const isAdmin = Boolean(customer?.isAdmin)

  // Refresh the sidebar badges when moving between admin pages.
  useEffect(() => {
    if (!isAdmin) return
    let active = true
    Promise.all([
      adminApi.tickets({ status: 'Open', pageSize: 1 }),
      adminApi.fulfillment({ pageSize: 1 }),
      adminApi.inventory({ pageSize: 1 }),
    ])
      .then(([tickets, deliveries, inventory]) => {
        if (active) setBadges({ tickets: tickets.total, deliveries: deliveries.total, stock: inventory.summary.low + inventory.summary.out })
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [isAdmin, location.pathname])

  // Keyboard shortcuts: ⌘K search, / filter search, R refresh, G+letter navigation, ? help.
  useEffect(() => {
    if (!isAdmin) return
    let goPending = 0
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((open) => !open)
        return
      }
      const target = event.target as HTMLElement | null
      const typing = target?.closest('input, textarea, select, [contenteditable="true"]')
      if (typing || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[aria-modal="true"]')) return
      const key = event.key.toLowerCase()
      if (goPending && Date.now() - goPending < 1200 && GO_TO[key]) {
        event.preventDefault()
        goPending = 0
        navigate(GO_TO[key].to)
        return
      }
      goPending = 0
      if (key === 'g') goPending = Date.now()
      else if (event.key === '/') {
        const input = document.querySelector<HTMLInputElement>('[data-panel-search]')
        if (input) { event.preventDefault(); input.focus(); input.select() }
      } else if (key === 'r') {
        document.querySelector<HTMLButtonElement>('[data-panel-refresh]:not(:disabled)')?.click()
      } else if (event.key === '?') {
        setShortcutsOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isAdmin, navigate])

  const gate = !sessionChecked ? (
    <PageLoading inline />
  ) : !customer ? (
    <div className="panel-gate">
      <h1>Admin sign-in required</h1>
      <p>Sign in with an administrator account to manage the store.</p>
      <Link className="panel-button panel-button-primary" state={{ from: location.pathname + location.search }} to="/login">Sign in</Link>
    </div>
  ) : !isAdmin ? (
    <div className="panel-gate">
      <h1>Administrator access required</h1>
      <p>{customer.email} is a customer account. Ask an administrator to grant access, or run <code>npm run admin:grant -- {customer.email}</code> in backend/.</p>
      <Link className="panel-button" to="/account">Go to my account</Link>
    </div>
  ) : undefined

  return (
    <>
    <PanelLayout
      beforeNav={isAdmin && (
        <button className="panel-search-trigger" onClick={() => setSearchOpen(true)} type="button">
          <Search size={15} aria-hidden="true" /> <span>Search</span> <kbd>⌘K</kbd>
        </button>
      )}
      footer={customer && (
        <>
          <div className="panel-user">
            <span className="panel-avatar" aria-hidden="true">{customer.name.slice(0, 1).toUpperCase()}</span>
            <span><b>{customer.name}</b><small>{customer.email}</small></span>
            <span className="panel-user-actions">
              <Link aria-label="View store" className="panel-icon-button" title="View store" to="/"><Store size={16} /></Link>
              <button aria-label="Sign out" className="panel-icon-button" onClick={() => void logout()} title="Sign out" type="button">
                <LogOut size={16} />
              </button>
            </span>
          </div>
        </>
      )}
      gate={gate}
      nav={isAdmin ? [
        { id: 'home', items: [
          { to: '/admin', label: 'Dashboard', icon: BarChart3, end: true },
        ] },
        { id: 'sales', label: 'Sales', items: [
          { to: '/admin/pos', label: 'Point of sale', icon: Calculator },
          { to: '/admin/orders', label: 'Orders', icon: ShoppingCart },
          { to: '/admin/fulfillment', label: 'Fulfillment', icon: PackageCheck, badge: badges.deliveries },
          { to: '/admin/payments', label: 'Payments', icon: CreditCard },
        ] },
        { id: 'catalog', label: 'Catalog', items: [
          { to: '/admin/products', label: 'Products', icon: Package },
          { to: '/admin/inventory', label: 'Inventory', icon: Boxes, badge: badges.stock },
          { to: '/admin/promotions', label: 'Promotions', icon: BadgePercent },
        ] },
        { id: 'procurement', label: 'Procurement', items: [
          { to: '/admin/suppliers-expenses', label: 'Suppliers & expenses', icon: Warehouse },
        ] },
        { id: 'customers', label: 'Customers', items: [
          { to: '/admin/customers', label: 'Customers', icon: Users },
          { to: '/admin/support', label: 'Support', icon: LifeBuoy, badge: badges.tickets },
        ] },
        { id: 'insights', label: 'Insights', items: [
          { to: '/admin/reports', label: 'Reports', icon: FileBarChart },
          { to: '/admin/activity', label: 'Activity log', icon: Activity },
        ] },
        { id: 'system', label: 'System', items: [
          { to: '/admin/settings', label: 'Settings & alerts', icon: Settings },
        ] },
      ] : []}
      title="Admin panel"
      variant="admin"
    />
    <CommandPalette onClose={() => setSearchOpen(false)} open={searchOpen} />
    <ShortcutsDialog onClose={() => setShortcutsOpen(false)} open={shortcutsOpen} />
    </>
  )
}
