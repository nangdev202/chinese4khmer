import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

type PanelHeaderProps = {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
}

export function PanelHeader({ title, description, actions, back }: PanelHeaderProps) {
  return (
    <header className="panel-header">
      <div>
        {back && (
          <Link className="panel-back" to={back.to}>
            <ArrowLeft size={14} aria-hidden="true" /> {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="panel-header-actions">{actions}</div>}
    </header>
  )
}
