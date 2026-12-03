import { createContext, useContext } from 'react'
import type { Product } from '../types/store'

export type FavoritesValue = {
  /** IDs of the signed-in customer's saved products (empty for visitors). */
  ids: ReadonlySet<string>
  count: number
  /** True once the saved list has loaded (or there is nothing to load). */
  ready: boolean
  isFavorite: (productId: string) => boolean
  /** Saves or unsaves a product. Visitors are sent to sign in first. Resolves to the new state. */
  toggle: (product: Pick<Product, 'id'>) => Promise<boolean>
}

export const FavoritesContext = createContext<FavoritesValue | null>(null)

/** Favorites (the wishlist) shared by product cards, the product page, the header and the account panel. */
export function useFavorites() {
  const value = useContext(FavoritesContext)
  if (!value) throw new Error('useFavorites must be used inside FavoritesProvider')
  return value
}
