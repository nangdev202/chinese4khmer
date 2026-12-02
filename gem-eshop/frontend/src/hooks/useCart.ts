import { useCallback, useEffect, useState } from 'react'
import type { CartItem, Product } from '../types/store'

const STORAGE_KEY = 'gemcart'

/** Reads the saved cart, ignoring anything corrupt or from an older format instead of crashing. */
function loadCart(): CartItem[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(saved)
      ? saved.filter((item): item is CartItem =>
          typeof item?.product?.id === 'string' && typeof item.product.price === 'number')
      : []
  } catch {
    return []
  }
}

/** Cart contents persisted to localStorage. Prices shown here are estimates; the API reprices orders. */
export function useCart() {
  const [items, setItems] = useState<CartItem[]>(loadCart)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      // Storage full or blocked (private mode): the cart still works for this visit.
    }
  }, [items])

  const add = useCallback((product: Product, playerId?: string, optionId?: string) => {
    const optionName = product.options?.find((option) => option.id === optionId)?.name
    setItems((current) => [
      ...current,
      {
        product,
        ...(playerId ? { playerId } : {}),
        ...(optionId && optionName ? { optionId, optionName } : {}),
      },
    ])
  }, [])

  const remove = useCallback((index: number) => {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))
  }, [])

  const clear = useCallback(() => setItems([]), [])

  return { items, add, remove, clear }
}

export type Cart = ReturnType<typeof useCart>
