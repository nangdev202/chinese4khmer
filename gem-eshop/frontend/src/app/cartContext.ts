import { createContext, useContext } from 'react'
import type { Cart } from '../hooks/useCart'

/** The cart, for pages that are not handed it as props (wishlist, "buy again" on orders). */
export const CartContext = createContext<Cart | null>(null)

export function useCartContext() {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCartContext must be used inside AppRoutes')
  return value
}
