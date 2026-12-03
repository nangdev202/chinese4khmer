import { ordersApi } from '../api'
import type { StoreOrder } from '../types/store'
import { useAsync } from './useAsync'

/** Loads one of the customer's orders. The list copy wins: it carries client-side payment state. */
export function useCustomerOrder(orderId: string, orders: StoreOrder[]) {
  const detail = useAsync(() => ordersApi.detail(orderId), orderId)
  const order = orders.find((item) => item.id === orderId) ?? detail.data?.order
  return { ...detail, order }
}

export type CustomerOrderDetail = ReturnType<typeof useCustomerOrder>
