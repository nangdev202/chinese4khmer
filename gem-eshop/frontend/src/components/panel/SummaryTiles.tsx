import type { CSSProperties, ReactNode } from 'react'

export type SummaryTile = {
  key: string
  label: string
  value: ReactNode
  hint?: ReactNode
  icon: ReactNode
  tone?: 'green' | 'blue' | 'amber' | 'violet' | 'red' | 'neutral'
  /** Makes the tile a quick filter. */
  onClick?: () => void
  active?: boolean
  /** Draws attention (e.g. out-of-stock count above zero). */
  alert?: boolean
}

/** Row of key-figure tiles above a list; tiles with onClick act as one-tap filters. */
export function SummaryTiles({ tiles, label }: { tiles: SummaryTile[]; label: string }) {
  return (
    <section aria-label={label} className="summary-tiles" style={{ '--tile-count': tiles.length } as CSSProperties}>
      {tiles.map((tile) => {
        const body = (
          <>
            <span className={`summary-tile-icon tone-${tile.tone ?? 'neutral'}`} aria-hidden="true">{tile.icon}</span>
            <span className="summary-tile-text">
              <span className="summary-tile-label">{tile.label}</span>
              <strong className="summary-tile-value">{tile.value}</strong>
              {tile.hint && <small className="summary-tile-hint">{tile.hint}</small>}
            </span>
          </>
        )
        const className = `summary-tile${tile.active ? ' is-active' : ''}${tile.alert ? ' is-alert' : ''}`
        return tile.onClick ? (
          <button aria-pressed={Boolean(tile.active)} className={`${className} is-button`} key={tile.key} onClick={tile.onClick} type="button">{body}</button>
        ) : (
          <div className={className} key={tile.key}>{body}</div>
        )
      })}
    </section>
  )
}
