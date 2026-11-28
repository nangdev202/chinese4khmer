import type { StoreOrder } from '../types/store'

const storageKey = 'gemcambo-orders'

function isStoreOrder(value: unknown): value is StoreOrder {
  if (typeof value !== 'object' || value === null) return false
  const order = value as Record<string, unknown>
  return (
    typeof order.id === 'string' &&
    typeof order.createdAt === 'string' &&
    typeof order.name === 'string' &&
    typeof order.email === 'string' &&
    typeof order.itemCount === 'number' &&
    Number.isInteger(order.itemCount) &&
    order.itemCount >= 0 &&
    typeof order.total === 'number' &&
    Number.isFinite(order.total) &&
    order.status === 'Awaiting payment'
  )
}

export function loadOrders(): StoreOrder[] {
  const savedOrders = window.localStorage.getItem(storageKey)
  if (savedOrders === null) return []

  const parsedOrders: unknown = JSON.parse(savedOrders)
  if (!Array.isArray(parsedOrders)) {
    throw new Error('Saved order history is invalid. Clear the GEMCambo order data to continue.')
  }

  const orders: StoreOrder[] = []
  for (const order of parsedOrders) {
    if (!isStoreOrder(order)) {
      throw new Error('Saved order history is invalid. Clear the GEMCambo order data to continue.')
    }
    orders.push(order)
  }
  return orders
}

export function saveOrders(orders: StoreOrder[]) {
  window.localStorage.setItem(storageKey, JSON.stringify(orders))
}
