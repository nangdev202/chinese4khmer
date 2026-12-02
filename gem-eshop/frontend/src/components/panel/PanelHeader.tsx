import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

type PanelHeaderProps = {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** Parent page; shown as the middle breadcrumb. */
  back?: { to: string; label: string }
  /** Last breadcrumb when `title` is not plain text (e.g. "Order #15"). */
  crumb?: string
  /** Small facts under the description (counts, dates, status). */
  meta?: ReactNode
}

const ROOTS = [
  { prefix: '/admin', to: '/admin', label: 'Admin' },
  { prefix: '/account', to: '/account', label: 'My account' },
]

/** Page title block: breadcrumbs, title, description, meta line and page actions. */
export function PanelHeader({ title, description, actions, back, crumb, meta }: PanelHeaderProps) {
  const { pathname } = useLocation()
  const root = ROOTS.find((item) => pathname.startsWith(item.prefix))
  const current = crumb ?? (typeof title === 'string' ? title : undefined)
  const showCrumbs = root && pathname.replace(/\/$/, '') !== root.to

  return (
    <header className="panel-header">
      <div className="panel-header-main">
        {showCrumbs && (
          <nav aria-label="Breadcrumb" className="panel-breadcrumbs">
            <Link to={root.to}>{root.label}</Link>
            {back && back.to !== root.to && (
              <>
                <ChevronRight size={13} aria-hidden="true" />
                <Link to={back.to}>{back.label}</Link>
              </>
            )}
            {current && (
              <>
                <ChevronRight size={13} aria-hidden="true" />
                <span aria-current="page">{current}</span>
              </>
            )}
          </nav>
        )}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {meta && <div className="panel-header-meta">{meta}</div>}
      </div>
      {actions && <div className="panel-header-actions">{actions}</div>}
    </header>
  )
}
