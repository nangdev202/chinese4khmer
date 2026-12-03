import type { OrderEvent, OrderLine } from '../types/admin'
import type { CartItem, CartQuote, OrderPaymentMethod, StoreOrder } from '../types/store'
import { apiRequest, jsonBody } from './client'

function orderLines(items: CartItem[]) {
  return items.map(({ product, playerId, optionId }) => ({
    productId: product.id,
    ...(optionId ? { optionId } : {}),
    ...(playerId ? { playerId } : {}),
  }))
}

/** /api/orders: the signed-in customer's orders. Prices are always computed on the server. */
export const ordersApi = {
  async list() {
    return (await apiRequest<{ orders: StoreOrder[] }>('/orders')).orders
  },
  /** One order with its items, delivered codes, and timeline. */
  detail(orderId: string) {
    return apiRequest<{ order: StoreOrder; items: OrderLine[]; events: OrderEvent[] }>(`/orders/${encodeURIComponent(orderId)}`)
  },
  async create(customer: { name: string; email: string }, items: CartItem[], paymentMethod: OrderPaymentMethod = 'khqr', promotionCode?: string) {
    const { order } = await apiRequest<{ order: StoreOrder }>('/orders', jsonBody('POST', {
      ...customer,
      paymentMethod,
      ...(promotionCode ? { promotionCode } : {}),
      items: orderLines(items),
    }))
    return order
  },
  /** Pays an unpaid order from the wallet balance; returns the now-paid order. */
  async payWithWallet(orderId: string) {
    return (await apiRequest<{ order: StoreOrder }>(`/orders/${encodeURIComponent(orderId)}/pay-with-wallet`, { method: 'POST' })).order
  },
  /** Cancels an unpaid order (it becomes Failed). */
  async cancel(orderId: string) {
    return (await apiRequest<{ order: StoreOrder }>(`/orders/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' })).order
  },
  /** Live prices for the cart: sales plus an optional coupon code. Nothing is reserved. */
  async quote(items: CartItem[], promotionCode?: string) {
    return (await apiRequest<{ quote: CartQuote }>('/orders/quote', jsonBody('POST', {
      items: orderLines(items),
      ...(promotionCode ? { promotionCode } : {}),
    }))).quote
  },
}
