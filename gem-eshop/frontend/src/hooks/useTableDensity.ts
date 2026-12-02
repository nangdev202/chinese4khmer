import { useCallback, useEffect, useState } from 'react'

export type TableDensity = 'comfortable' | 'compact'
const KEY = 'panel-table-density'
const EVENT = 'panel-density-change'

function read(): TableDensity {
  try {
    return window.localStorage.getItem(KEY) === 'compact' ? 'compact' : 'comfortable'
  } catch {
    return 'comfortable'
  }
}

function apply(density: TableDensity) {
  document.documentElement.dataset.tableDensity = density
}

/** Row density for admin tables, remembered per browser and applied page-wide via <html data-table-density>. */
export function useTableDensity() {
  const [density, setDensity] = useState<TableDensity>(read)

  useEffect(() => {
    apply(density)
    const sync = () => setDensity(read())
    window.addEventListener(EVENT, sync)
    return () => window.removeEventListener(EVENT, sync)
  }, [density])

  const toggle = useCallback(() => {
    const next: TableDensity = read() === 'compact' ? 'comfortable' : 'compact'
    try { window.localStorage.setItem(KEY, next) } catch { /* private mode: keep for this page only */ }
    apply(next)
    setDensity(next)
    window.dispatchEvent(new Event(EVENT))
  }, [])

  return [density, toggle] as const
}
