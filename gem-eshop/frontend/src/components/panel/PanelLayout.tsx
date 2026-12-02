import { useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { Menu, X } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { BrandLogo } from '../ui/BrandLogo'

export type PanelNavItem = {
  to: string
  label: string
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>
  end?: boolean
  badge?: number
}

type PanelLayoutProps = {
  variant: 'admin' | 'account'
  title: string
  nav: PanelNavItem[]
  /** Shown at the bottom of the sidebar (user, sign out, language). */
  footer?: ReactNode
  /** Rendered instead of the page (e.g. sign-in required). */
  gate?: ReactNode
  /** Shown above the navigation (e.g. a search button). */
  beforeNav?: ReactNode
}

/** Sidebar + content shell shared by the admin panel and the customer account panel. */
export function PanelLayout({ variant, title, nav, footer, gate, beforeNav }: PanelLayoutProps) {
  const [open, setOpen] = useState(false)

  return (
    <div className={`panel-shell panel-shell-${variant}`}>
      <aside className={`panel-sidebar${open ? ' is-open' : ''}`}>
        <div className="panel-sidebar-top">
          <BrandLogo />
          <button
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="panel-menu-toggle"
            onClick={() => setOpen((current) => !current)}
            type="button"
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
        <div className="panel-sidebar-body">
          {beforeNav}
          <span className="panel-sidebar-title">{title}</span>
          <nav aria-label={title} className="panel-nav">
            {nav.map(({ to, label, icon: Icon, end, badge }) => (
              <NavLink
                className={({ isActive }) => `panel-nav-link${isActive ? ' is-active' : ''}`}
                end={end}
                key={to}
                onClick={() => setOpen(false)}
                to={to}
              >
                <Icon aria-hidden size={17} />
                <span>{label}</span>
                {badge ? <b className="panel-nav-badge">{badge > 99 ? '99+' : badge}</b> : null}
              </NavLink>
            ))}
          </nav>
          {footer && <div className="panel-sidebar-footer">{footer}</div>}
        </div>
      </aside>
      <main className="panel-main">{gate ?? <Outlet />}</main>
    </div>
  )
}
