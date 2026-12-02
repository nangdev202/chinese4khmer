import { useEffect, useRef, useState } from 'react'
import { formatAmount, formatCompactUsd } from '../../utils/format'

type Point = { day: string; orders: number; revenue: number }

const HEIGHT = 220
const PAD = { top: 12, right: 8, bottom: 26, left: 46 }
const BAR_MAX = 24
const GAP = 2

/** Rounds the axis maximum up to 1, 2 or 5 × 10^n so ticks land on readable values. */
function niceMax(value: number) {
  if (value <= 0) return 1
  const exponent = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 5, 10].find((candidate) => candidate * exponent >= value) ?? 10
  return step * exponent
}

/** Column with a 4px rounded top and a square base on the baseline. */
function columnPath(x: number, y: number, width: number, height: number) {
  const r = Math.min(4, width / 2, height)
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`
}

type Group = 'day' | 'week' | 'month'

/** Axis (short) and tooltip/table (long) label for a day, a week starting that day, or a month. */
function dayLabel(day: string, style: 'short' | 'long', group: Group = 'day') {
  const [year, month, date] = day.split('-').map(Number)
  const value = new Date(year, month - 1, date)
  if (group === 'month') {
    return new Intl.DateTimeFormat('en-US', style === 'short' ? { month: 'short' } : { month: 'long', year: 'numeric' }).format(value)
  }
  const text = new Intl.DateTimeFormat('en-US', style === 'short'
    ? { month: 'short', day: 'numeric' }
    : { weekday: 'short', month: 'short', day: 'numeric' }).format(value)
  return group === 'week' && style === 'long' ? `Week of ${text}` : text
}

const GROUP_NOUN: Record<Group, string> = { day: 'Day', week: 'Week', month: 'Month' }

/**
 * Paid revenue per day (or per week/month with `group`) as a single-series column chart,
 * with a hover tooltip and a table view.
 */
export function RevenueChart({ data, group = 'day' }: { data: Point[]; group?: Group }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const element = wrapRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.floor(entry.contentRect.width))))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const innerWidth = width - PAD.left - PAD.right
  const innerHeight = HEIGHT - PAD.top - PAD.bottom
  const max = niceMax(Math.max(...data.map((point) => point.revenue), 0))
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => fraction * max)
  const band = innerWidth / Math.max(1, data.length)
  const barWidth = Math.max(2, Math.min(BAR_MAX, band - GAP))
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(innerWidth / 70)))
  const activePoint = active === null ? undefined : data[active]

  return (
    <div className="revenue-chart" ref={wrapRef}>
      <svg aria-label={`Revenue per ${GROUP_NOUN[group].toLowerCase()}`} height={HEIGHT} role="img" width={width}>
        {ticks.map((tick) => {
          const y = PAD.top + innerHeight - (tick / max) * innerHeight
          return (
            <g key={tick}>
              <line className="chart-grid" x1={PAD.left} x2={width - PAD.right} y1={y} y2={y} />
              <text className="chart-axis-label" textAnchor="end" x={PAD.left - 8} y={y + 4}>{formatCompactUsd(tick)}</text>
            </g>
          )
        })}
        {data.map((point, index) => {
          const height = (point.revenue / max) * innerHeight
          const x = PAD.left + index * band + (band - barWidth) / 2
          const y = PAD.top + innerHeight - height
          // Always label the last day; drop a regular label that would sit too close to it.
          const last = data.length - 1
          const showLabel = index === last || (index % labelEvery === 0 && last - index >= labelEvery * 0.6)
          return (
            <g key={point.day}>
              {height > 0 && (
                <path
                  className={`chart-bar${active === index ? ' is-active' : ''}`}
                  d={columnPath(x, y, barWidth, height)}
                />
              )}
              {showLabel && (
                <text className="chart-axis-label" textAnchor="middle" x={PAD.left + index * band + band / 2} y={HEIGHT - 8}>
                  {dayLabel(point.day, 'short', group)}
                </text>
              )}
              {/* Hit target: the whole column band, larger than the bar. */}
              <rect
                fill="transparent"
                height={innerHeight}
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
                width={band}
                x={PAD.left + index * band}
                y={PAD.top}
              />
            </g>
          )
        })}
        <line className="chart-baseline" x1={PAD.left} x2={width - PAD.right} y1={PAD.top + innerHeight} y2={PAD.top + innerHeight} />
      </svg>
      {activePoint && active !== null && (
        <div
          className="chart-tooltip"
          role="status"
          style={{
            left: Math.min(width - 150, Math.max(0, PAD.left + active * band + band / 2 - 75)),
            top: 4,
          }}
        >
          <span>{dayLabel(activePoint.day, 'long', group)}</span>
          <b>{formatAmount(activePoint.revenue)}</b>
          <small>{activePoint.orders} order{activePoint.orders === 1 ? '' : 's'} placed</small>
        </div>
      )}
      <details className="chart-table">
        <summary>View as table</summary>
        <table>
          <thead><tr><th>{GROUP_NOUN[group]}</th><th>Orders</th><th>Paid revenue</th></tr></thead>
          <tbody>
            {data.filter((point) => point.orders || point.revenue).map((point) => (
              <tr key={point.day}><td>{dayLabel(point.day, 'long', group)}</td><td>{point.orders}</td><td>{formatAmount(point.revenue)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

/** Horizontal bars, one per row, each labeled with its name and value (no legend needed). */
export function BarList({ rows, format = formatAmount }: {
  rows: { key: string; label: string; value: number; detail?: string }[]
  format?: (value: number) => string
}) {
  const max = Math.max(...rows.map((row) => row.value), 0)
  return (
    <ul className="bar-list">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="bar-list-text">
            <span>{row.label}</span>
            <b>{format(row.value)}</b>
          </div>
          <div className="bar-list-track">
            <i style={{ width: `${max ? Math.max(2, (row.value / max) * 100) : 0}%` }} />
          </div>
          {row.detail && <small>{row.detail}</small>}
        </li>
      ))}
    </ul>
  )
}
