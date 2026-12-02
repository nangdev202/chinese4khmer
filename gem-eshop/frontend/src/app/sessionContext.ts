import { createContext, useContext } from 'react'
import type { StoreCustomer } from '../types/store'

export type SessionValue = {
  /** The signed-in customer, or null for visitors. */
  customer: StoreCustomer | null
  /** False until the first /auth/session check finishes (avoid redirecting before then). */
  sessionChecked: boolean
  setCustomer: (customer: StoreCustomer | null) => void
  logout: () => Promise<void>
}

export const SessionContext = createContext<SessionValue | null>(null)

/** Session shared by the storefront, account panel and admin panel. */
export function useSession() {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside AppRoutes')
  return value
}
