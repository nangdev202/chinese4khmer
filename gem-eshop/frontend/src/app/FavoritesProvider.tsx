import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { wishlistApi } from '../api'
import type { StoreCustomer } from '../types/store'
import { FavoritesContext, type FavoritesValue } from './favoritesContext'

/**
 * Keeps the wishlist IDs in memory so every heart on the page agrees. Toggles are optimistic and
 * roll back if the API refuses.
 */
export function FavoritesProvider({ customer, children }: { customer: StoreCustomer | null; children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set())
  const [ready, setReady] = useState(false)
  const idsRef = useRef(ids)
  useEffect(() => { idsRef.current = ids }, [ids])

  useEffect(() => {
    let active = true
    if (!customer) {
      void Promise.resolve().then(() => {
        if (!active) return
        setIds(new Set())
        setReady(true)
      })
      return () => { active = false }
    }
    void Promise.resolve().then(() => { if (active) setReady(false) })
    wishlistApi.list()
      .then((products) => { if (active) setIds(new Set(products.map((product) => product.id))) })
      .catch(() => undefined)
      .finally(() => { if (active) setReady(true) })
    return () => { active = false }
  }, [customer])

  const toggle = useCallback(async ({ id }: { id: string }) => {
    if (!customer) {
      navigate('/login', { state: { from: location.pathname + location.search } })
      return false
    }
    const wasSaved = idsRef.current.has(id)
    const flip = (save: boolean) => setIds((current) => {
      const next = new Set(current)
      if (save) next.add(id)
      else next.delete(id)
      return next
    })
    flip(!wasSaved)
    try {
      if (wasSaved) await wishlistApi.remove(id)
      else await wishlistApi.add(id)
      return !wasSaved
    } catch (error) {
      flip(wasSaved)
      throw error
    }
  }, [customer, location.pathname, location.search, navigate])

  const value = useMemo<FavoritesValue>(() => ({
    ids,
    count: ids.size,
    ready,
    isFavorite: (productId) => ids.has(productId),
    toggle,
  }), [ids, ready, toggle])

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}
