import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'

/** Percentage change, or null when there is nothing to compare against. */
function change(now: number, before: number) {
  if (!before) return now ? null : 0
  return ((now - before) / before) * 100
}

/**
 * Up/down chip comparing a figure with an earlier period. `against` names that period
 * ("prior 30d", "previous period"); `lowerIsBetter` flips the colours (e.g. refunds).
 */
export function Trend({ now, before, against, lowerIsBetter = false }: { now: number; before: number; against: string; lowerIsBetter?: boolean }) {
  const pct = change(now, before)
  if (pct === null) return <span className="dash-trend is-new">New vs {against}</span>
  const rounded = Math.round(pct)
  const good = lowerIsBetter ? rounded < 0 : rounded > 0
  const tone = rounded === 0 ? 'is-flat' : good ? 'is-up' : 'is-down'
  const Icon = rounded > 0 ? ArrowUpRight : rounded < 0 ? ArrowDownRight : Minus
  return (
    <span className={`dash-trend ${tone}`} title={`${against}: ${before.toLocaleString('en-US', { maximumFractionDigits: 2 })}`}>
      <Icon size={13} aria-hidden="true" /> {Math.abs(rounded)}% <small>vs {against}</small>
    </span>
  )
}

/** Headline figure card. Tone classes (`tone-green` etc.) are styled inside `.dash`. */
export function Kpi({ icon, tone, label, value, foot }: { icon: ReactNode; tone: string; label: string; value: ReactNode; foot: ReactNode }) {
  return (
    <article className="dash-kpi">
      <div className="dash-kpi-head">
        <span className={`dash-kpi-icon tone-${tone}`} aria-hidden="true">{icon}</span>
        <span className="dash-kpi-label">{label}</span>
      </div>
      <strong className="dash-kpi-value">{value}</strong>
      <div className="dash-kpi-foot">{foot}</div>
    </article>
  )
}
