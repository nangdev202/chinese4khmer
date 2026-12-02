import { useEffect, useState } from 'react'
import {
  Activity,
  BarChart3,
  PackageCheck,
  Search,
  CreditCard,
  LifeBuoy,
  LogOut,
  Package,
  Settings,
  ShoppingCart,
  Store,
  Users,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { adminApi } from '../../api'
import { useSession } from '../../app/sessionContext'
import { CommandPalette } from '../../components/panel/CommandPalette'
import { PanelLayout } from '../../components/panel/PanelLayout'
import { PageLoading } from '../../components/ui/PageLoading'

/** /admin/*: administrator panel. Visitors see a sign-in prompt, customers a 403 notice. */
export function AdminLayout() {
  const { customer, sessionChecked, logout } = useSession()
  const location = useLocation()
  const [badges, setBadges] = useState({ tickets: 0, deliveries: 0 })
  const [searchOpen, setSearchOpen] = useState(false)
  const isAdmin = Boolean(customer?.isAdmin)

  // Refresh the sidebar badges when moving between admin pages.
  useEffect(() => {
    if (!isAdmin) return
    let active = true
    Promise.all([adminApi.tickets({ status: 'Open', pageSize: 1 }), adminApi.fulfillment({ pageSize: 1 })])
      .then(([tickets, deliveries]) => { if (active) setBadges({ tickets: tickets.total, deliveries: deliveries.total }) })
      .catch(() => undefined)
    return () => { active = false }
  }, [isAdmin, location.pathname])

  // ⌘K / Ctrl+K opens search from anywhere in the admin panel.
  useEffect(() => {
    if (!isAdmin) return
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isAdmin])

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
          <Link className="panel-nav-link" to="/"><Store aria-hidden size={17} /><span>View store</span></Link>
          <div className="panel-user">
            <span className="panel-avatar" aria-hidden="true">{customer.name.slice(0, 1).toUpperCase()}</span>
            <span><b>{customer.name}</b><small>{customer.email}</small></span>
            <button aria-label="Sign out" className="panel-icon-button" onClick={() => void logout()} title="Sign out" type="button">
              <LogOut size={16} />
            </button>
          </div>
        </>
      )}
      gate={gate}
      nav={isAdmin ? [
        { to: '/admin', label: 'Dashboard', icon: BarChart3, end: true },
        { to: '/admin/orders', label: 'Orders', icon: ShoppingCart },
        { to: '/admin/fulfillment', label: 'Fulfillment', icon: PackageCheck, badge: badges.deliveries },
        { to: '/admin/products', label: 'Products', icon: Package },
        { to: '/admin/customers', label: 'Customers', icon: Users },
        { to: '/admin/support', label: 'Support', icon: LifeBuoy, badge: badges.tickets },
        { to: '/admin/payments', label: 'Payments', icon: CreditCard },
        { to: '/admin/activity', label: 'Activity log', icon: Activity },
        { to: '/admin/settings', label: 'Settings & alerts', icon: Settings },
      ] : []}
      title="Admin panel"
      variant="admin"
    />
    <CommandPalette onClose={() => setSearchOpen(false)} open={searchOpen} />
    </>
  )
}
