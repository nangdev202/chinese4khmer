import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * List filters kept in the URL (?status=Paid&page=2) so they survive reloads and can be shared.
 * Changing any filter other than `page` goes back to page 1.
 */
export function useSearchFilters<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams()

  const values = useMemo(() => {
    const result = { page: Math.max(1, Number(params.get('page')) || 1) } as Record<K, string> & { page: number }
    for (const key of keys) (result as Record<string, string | number>)[key] = params.get(key) ?? ''
    return result
  }, [params, keys])

  const update = useCallback((patch: Partial<Record<K | 'page', string | number>>) => {
    setParams((current) => {
      const next = new URLSearchParams(current)
      for (const [key, value] of Object.entries(patch)) {
        if (value === '' || value === undefined || (key === 'page' && value === 1)) next.delete(key)
        else next.set(key, String(value))
      }
      if (!('page' in patch)) next.delete('page')
      return next
    }, { replace: true })
  }, [setParams])

  return [values, update] as const
}
