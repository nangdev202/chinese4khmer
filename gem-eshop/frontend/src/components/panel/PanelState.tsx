import type { ReactNode } from 'react'
import { AlertTriangle, RotateCw } from 'lucide-react'
import { PageLoading } from '../ui/PageLoading'

/** Loading spinner, error with retry, or the content. */
export function PanelState({
  loading,
  error,
  onRetry,
  hasData,
  children,
}: {
  loading: boolean
  error?: string
  onRetry?: () => void
  hasData: boolean
  children: ReactNode
}) {
  if (error && !hasData) {
    return (
      <div className="panel-card panel-error" role="alert">
        <AlertTriangle size={20} aria-hidden="true" />
        <p>{error}</p>
        {onRetry && (
          <button className="panel-button" onClick={onRetry} type="button">
            <RotateCw size={14} aria-hidden="true" /> Retry
          </button>
        )}
      </div>
    )
  }
  if (loading && !hasData) return <PageLoading inline />
  return <>{children}</>
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="panel-empty">
      {icon && <span className="panel-empty-icon">{icon}</span>}
      <h2>{title}</h2>
      {children}
    </div>
  )
}

export function StatCard({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'alert' }) {
  return (
    <article className={`panel-stat${tone === 'alert' ? ' panel-stat-alert' : ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </article>
  )
}
