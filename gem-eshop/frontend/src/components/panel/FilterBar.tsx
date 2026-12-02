import type { ReactNode } from 'react'
import { CalendarDays, Rows3, Rows4, X } from 'lucide-react'
import { useTableDensity } from '../../hooks/useTableDensity'
import { SearchBox } from './SearchBox'

export type FilterOption = { value: string; label: string; count?: number }

export type SelectFilter = {
  key: string
  label: string
  options: FilterOption[]
  /** Label of the empty option ("All statuses"). */
  allLabel?: string
}

type Values = Record<string, string | number>
type Patch = Record<string, string | number>

type FilterBarProps = {
  values: Values
  onChange: (patch: Patch) => void
  search?: { key?: string; placeholder: string }
  /** Segmented tabs shown first (e.g. ticket status). */
  tabs?: { key: string; label: string; options: FilterOption[] }
  selects?: SelectFilter[]
  /** URL keys holding YYYY-MM-DD dates. */
  dateRange?: { from: string; to: string; label?: string }
  total?: number
  /** Singular noun for the result count ("order" → "12 orders"). */
  noun?: string
  /** Extra controls on the right (export, etc.). */
  actions?: ReactNode
}

const day = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

function presetRange(preset: string) {
  const today = new Date()
  const back = (days: number) => day(new Date(today.getFullYear(), today.getMonth(), today.getDate() - days))
  switch (preset) {
    case 'today': return { from: day(today), to: day(today) }
    case 'yesterday': return { from: back(1), to: back(1) }
    case '7d': return { from: back(6), to: day(today) }
    case '30d': return { from: back(29), to: day(today) }
    case 'month': return { from: day(new Date(today.getFullYear(), today.getMonth(), 1)), to: day(today) }
    case 'lastMonth': return {
      from: day(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
      to: day(new Date(today.getFullYear(), today.getMonth(), 0)),
    }
    default: return { from: '', to: '' }
  }
}

const PRESETS: FilterOption[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
]

function currentPreset(from: string, to: string) {
  if (!from && !to) return ''
  return PRESETS.find((preset) => {
    const range = presetRange(preset.value)
    return range.from === from && range.to === to
  })?.value ?? 'custom'
}

const formatDay = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/**
 * Standard list toolbar: search, filter pills, date presets, density toggle, result count and
 * removable chips for every active filter. All values live in the URL (useSearchFilters).
 */
export function FilterBar({ values, onChange, search, tabs, selects = [], dateRange, total, noun, actions }: FilterBarProps) {
  const [density, toggleDensity] = useTableDensity()
  const text = (key: string) => String(values[key] ?? '')
  const searchKey = search?.key ?? 'q'

  const chips: { key: string; label: string; clear: Patch }[] = []
  if (search && text(searchKey)) chips.push({ key: searchKey, label: `Search: “${text(searchKey)}”`, clear: { [searchKey]: '' } })
  for (const filter of selects) {
    const value = text(filter.key)
    if (!value) continue
    const option = filter.options.find((item) => item.value === value)
    chips.push({ key: filter.key, label: `${filter.label}: ${option?.label ?? value}`, clear: { [filter.key]: '' } })
  }
  const from = dateRange ? text(dateRange.from) : ''
  const to = dateRange ? text(dateRange.to) : ''
  const preset = dateRange ? currentPreset(from, to) : ''
  if (dateRange && (from || to)) {
    const label = preset && preset !== 'custom'
      ? PRESETS.find((item) => item.value === preset)!.label
      : from && to ? `${formatDay(from)} – ${formatDay(to)}` : from ? `From ${formatDay(from)}` : `Until ${formatDay(to)}`
    chips.push({ key: 'date', label: `${dateRange.label ?? 'Date'}: ${label}`, clear: { [dateRange.from]: '', [dateRange.to]: '' } })
  }
  const clearAll = Object.assign({}, ...chips.map((chip) => chip.clear), tabs ? { [tabs.key]: '' } : {}) as Patch

  return (
    <div className="filter-bar">
      <div className="filter-bar-row">
        {tabs && (
          <div className="panel-segmented filter-tabs" role="group" aria-label={tabs.label}>
            {tabs.options.map((option) => (
              <button aria-pressed={text(tabs.key) === option.value} key={option.value || 'all'} onClick={() => onChange({ [tabs.key]: option.value })} type="button">
                {option.label}
                {option.count !== undefined && <span className="filter-tab-count">{option.count.toLocaleString('en-US')}</span>}
              </button>
            ))}
          </div>
        )}
        {search && (
          <SearchBox onChange={(q) => onChange({ [searchKey]: q })} placeholder={search.placeholder} value={text(searchKey)} />
        )}
        {selects.map((filter) => {
          const value = text(filter.key)
          return (
            <label className={`filter-pill${value ? ' is-active' : ''}`} key={filter.key}>
              <span className="filter-pill-label">{filter.label}</span>
              <select aria-label={filter.label} onChange={(event) => onChange({ [filter.key]: event.target.value })} value={value}>
                <option value="">{filter.allLabel ?? 'All'}</option>
                {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          )
        })}
        {dateRange && (
          <>
            <label className={`filter-pill${from || to ? ' is-active' : ''}`}>
              <span className="filter-pill-label"><CalendarDays size={13} aria-hidden="true" /> {dateRange.label ?? 'Date'}</span>
              <select
                aria-label={`${dateRange.label ?? 'Date'} range`}
                onChange={(event) => {
                  const next = event.target.value
                  if (next === 'custom') onChange({ [dateRange.from]: from || presetRange('7d').from, [dateRange.to]: to || day(new Date()) })
                  else {
                    const range = presetRange(next)
                    onChange({ [dateRange.from]: range.from, [dateRange.to]: range.to })
                  }
                }}
                value={preset}
              >
                <option value="">Any time</option>
                {PRESETS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                <option value="custom">Custom range…</option>
              </select>
            </label>
            {preset === 'custom' && (
              <span className="filter-dates">
                <input aria-label="From date" max={to || undefined} onChange={(event) => onChange({ [dateRange.from]: event.target.value })} type="date" value={from} />
                <span aria-hidden="true">→</span>
                <input aria-label="To date" min={from || undefined} onChange={(event) => onChange({ [dateRange.to]: event.target.value })} type="date" value={to} />
              </span>
            )}
          </>
        )}
        <div className="filter-bar-end">
          <button
            aria-label={density === 'compact' ? 'Comfortable rows' : 'Compact rows'}
            className="panel-icon-button"
            onClick={toggleDensity}
            title={density === 'compact' ? 'Comfortable rows' : 'Compact rows'}
            type="button"
          >
            {density === 'compact' ? <Rows3 size={16} /> : <Rows4 size={16} />}
          </button>
          {actions}
        </div>
      </div>
      {(chips.length > 0 || total !== undefined) && (
        <div className="filter-bar-meta">
          {total !== undefined && (
            <span className="filter-count" aria-live="polite">
              <b>{total.toLocaleString('en-US')}</b> {noun ? `${noun}${total === 1 ? '' : 's'}` : 'results'}
            </span>
          )}
          {chips.map((chip) => (
            <button className="panel-filter-chip" key={chip.key} onClick={() => onChange(chip.clear)} title="Remove filter" type="button">
              {chip.label} <X size={12} aria-hidden="true" />
            </button>
          ))}
          {chips.length > 1 && (
            <button className="filter-clear" onClick={() => onChange(clearAll)} type="button">Clear all</button>
          )}
        </div>
      )}
    </div>
  )
}
