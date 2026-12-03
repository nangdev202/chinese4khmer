import { useSyncExternalStore } from 'react'
import type { Product } from '../types/store'

const STORAGE_KEY = 'gem-recently-viewed'
const LIMIT = 8

type Listener = () => void
const listeners = new Set<Listener>()
let cache: Product[] | undefined

function read(): Product[] {
  if (cache) return cache
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    cache = Array.isArray(saved)
      ? saved.filter((item): item is Product => typeof item?.id === 'string' && typeof item.price === 'number')
      : []
  } catch {
    cache = []
  }
  return cache
}

/** Remembers a product the visitor opened (newest first, at most 8, this browser only). */
export function recordProductView(product: Product) {
  cache = [product, ...read().filter((item) => item.id !== product.id)].slice(0, LIMIT)
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // Storage blocked: the list still works for this visit.
  }
  for (const listener of listeners) listener()
}

export function clearRecentlyViewed() {
  cache = []
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Products this browser opened recently, newest first. */
export function useRecentlyViewed() {
  return useSyncExternalStore(subscribe, read, () => [])
}
