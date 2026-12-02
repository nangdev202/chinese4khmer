import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'

type SortHeaderProps = {
  field: string
  label: string
  /** Current "field:asc|desc" (from the URL). */
  sort: string
  onSort: (sort: string) => void
  /** First click direction: 'desc' for amounts and dates, 'asc' for names. */
  first?: 'asc' | 'desc'
  numeric?: boolean
}

/** Clickable column header: first click sorts, second reverses, third goes back to the default order. */
export function SortHeader({ field, label, sort, onSort, first = 'desc', numeric }: SortHeaderProps) {
  const [current, direction] = sort.split(':')
  const active = current === field
  const next = !active ? `${field}:${first}` : direction === first ? `${field}:${first === 'asc' ? 'desc' : 'asc'}` : ''
  const Icon = !active ? ArrowUpDown : direction === 'asc' ? ArrowUp : ArrowDown
  return (
    <th aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'} className={numeric ? 'num' : undefined}>
      <button className={`sort-header${active ? ' is-active' : ''}`} onClick={() => onSort(next)} type="button">
        {label} <Icon size={12} aria-hidden="true" />
      </button>
    </th>
  )
}
