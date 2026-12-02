import type { OrderEvent, OrderLine } from '../types/admin'
import type { CartItem, OrderPaymentMethod, StoreOrder } from '../types/store'
import { apiRequest, jsonBody } from './client'

/** /api/orders: the signed-in customer's orders. Prices are always computed on the server. */
export const ordersApi = {
  async list() {
    return (await apiRequest<{ orders: StoreOrder[] }>('/orders')).orders
  },
  /** One order with its items, delivered codes, and timeline. */
  detail(orderId: string) {
    return apiRequest<{ order: StoreOrder; items: OrderLine[]; events: OrderEvent[] }>(`/orders/${encodeURIComponent(orderId)}`)
  },
  async create(customer: { name: string; email: string }, items: CartItem[], paymentMethod: OrderPaymentMethod = 'khqr') {
    const { order } = await apiRequest<{ order: StoreOrder }>('/orders', jsonBody('POST', {
      ...customer,
      paymentMethod,
      items: items.map(({ product, playerId, optionId }) => ({
        productId: product.id,
        ...(optionId ? { optionId } : {}),
        playerId,
      })),
    }))
    return order
  },
}
