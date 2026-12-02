import type { ReactNode } from 'react'

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('') || '?'
}

// A stable hue per person so the same customer always gets the same avatar color.
const HUES = ['lime', 'sky', 'amber', 'violet', 'rose', 'teal'] as const
function hue(seed: string) {
  let hash = 0
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return HUES[hash % HUES.length]
}

/** Initials avatar beside a name (or link) and a secondary line. */
export function CustomerCell({ name, sub, title, badge }: { name: string; sub?: ReactNode; title?: ReactNode; badge?: ReactNode }) {
  return (
    <span className="customer-cell">
      <span className={`customer-avatar hue-${hue(name || String(sub ?? ''))}`} aria-hidden="true">{initials(name)}</span>
      <span className="customer-cell-text">
        <span className="customer-cell-name">{title ?? <b>{name}</b>}{badge}</span>
        {sub && <small>{sub}</small>}
      </span>
    </span>
  )
}
