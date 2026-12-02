import { useEffect, useRef, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { ChevronDown, Menu, X } from 'lucide-react'
import { matchPath, NavLink, Outlet, useLocation } from 'react-router-dom'
import { BrandLogo } from '../ui/BrandLogo'

export type PanelNavItem = {
  to: string
  label: string
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>
  end?: boolean
  badge?: number
}

/** A titled section of the sidebar. Sections without a label are never collapsible. */
export type PanelNavGroup = {
  id: string
  label?: string
  items: PanelNavItem[]
}

type PanelLayoutProps = {
  variant: 'admin' | 'account'
  title: string
  /** Flat list (one untitled section) or titled sections. */
  nav: PanelNavItem[] | PanelNavGroup[]
  /** Shown at the bottom of the sidebar (user, sign out, language). */
  footer?: ReactNode
  /** Rendered instead of the page (e.g. sign-in required). */
  gate?: ReactNode
  /** Shown above the navigation (e.g. a search button). */
  beforeNav?: ReactNode
}

const isGroups = (nav: PanelNavItem[] | PanelNavGroup[]): nav is PanelNavGroup[] =>
  nav.length > 0 && 'items' in nav[0]

function readCollapsed(key: string): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** Sidebar + content shell shared by the admin panel and the customer account panel. */
export function PanelLayout({ variant, title, nav, footer, gate, beforeNav }: PanelLayoutProps) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const storageKey = `panel-nav-collapsed-${variant}`
  const [collapsed, setCollapsed] = useState<string[]>(() => readCollapsed(storageKey))
  const groups: PanelNavGroup[] = isGroups(nav) ? nav : [{ id: 'main', items: nav }]
  const navRef = useRef<HTMLElement>(null)

  // Keep the current page's link visible when the menu is taller than the screen.
  useEffect(() => {
    navRef.current?.querySelector('.panel-nav-link.is-active')?.scrollIntoView({ block: 'nearest' })
  }, [location.pathname])

  const isCurrent = (item: PanelNavItem) => Boolean(matchPath({ path: item.to, end: item.end ?? false }, location.pathname))

  function toggleGroup(id: string) {
    setCollapsed((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
      try { window.localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* private mode */ }
      return next
    })
  }

  const link = ({ to, label, icon: Icon, end, badge }: PanelNavItem) => (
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
  )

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
          <nav aria-label={title} className="panel-nav-scroll" ref={navRef}>
            {!groups.some((group) => group.label) && <span className="panel-sidebar-title">{title}</span>}
            {groups.map((group) => {
              if (!group.label) return <div className="panel-nav" key={group.id}>{group.items.map(link)}</div>
              const hasCurrent = group.items.some(isCurrent)
              // The section holding the current page always stays open.
              const isCollapsed = collapsed.includes(group.id) && !hasCurrent
              const badgeTotal = group.items.reduce((sum, item) => sum + (item.badge ?? 0), 0)
              const listId = `panel-nav-${variant}-${group.id}`
              return (
                <section className={`panel-nav-group${isCollapsed ? ' is-collapsed' : ''}`} key={group.id}>
                  <button
                    aria-controls={listId}
                    aria-expanded={!isCollapsed}
                    className="panel-nav-group-head"
                    disabled={hasCurrent}
                    onClick={() => toggleGroup(group.id)}
                    title={hasCurrent ? undefined : isCollapsed ? `Show ${group.label}` : `Hide ${group.label}`}
                    type="button"
                  >
                    <span>{group.label}</span>
                    {isCollapsed && badgeTotal > 0 && <b className="panel-nav-badge">{badgeTotal > 99 ? '99+' : badgeTotal}</b>}
                    <ChevronDown aria-hidden="true" className="panel-nav-group-chevron" size={14} />
                  </button>
                  <div className="panel-nav" hidden={isCollapsed} id={listId}>{group.items.map(link)}</div>
                </section>
              )
            })}
          </nav>
          {footer && <div className="panel-sidebar-footer">{footer}</div>}
        </div>
      </aside>
      <main className="panel-main">{gate ?? <Outlet />}</main>
    </div>
  )
}
