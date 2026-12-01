import { HttpError } from '../errors/httpError.js'
import { orderRepository, type OrderItem } from '../repositories/orderRepository.js'
import { paymentRepository } from '../repositories/paymentRepository.js'
import { catalogService } from './catalogService.js'

type RequestedOrderItem = Pick<OrderItem, 'productId' | 'playerId'> & {
  optionId?: string
}

export const orderService = {
  async create(userId: string, name: string, email: string, requestedItems: RequestedOrderItem[]) {
    if (!/^[1-9]\d*$/.test(userId) || !Number.isSafeInteger(Number(userId))) {
      throw new HttpError(401, 'Invalid user session')
    }
    const items = await Promise.all(requestedItems.map(async (item) => {
      const product = await catalogService.get(item.productId)
      if (!product) throw new HttpError(400, `Unknown product: ${item.productId}`)
      if (product.sourceUrl) {
        throw new HttpError(400, `${product.name} is a source listing and cannot be purchased here`)
      }
      const option = product.options?.find(({ id }) => id === item.optionId)
      if (product.options?.length && !option) {
        throw new HttpError(400, `Choose a valid option for ${product.name}`)
      }
      if (item.optionId && !option) {
        throw new HttpError(400, `Unknown product option: ${item.optionId}`)
      }
      if (product.category === 'Top-up' && !item.playerId?.trim()) {
        throw new HttpError(400, `Player ID is required for ${product.name}`)
      }
      if (product.id === 'mlbb-kh' && !/^\d+\(\d+\)$/.test(item.playerId?.trim() ?? '')) {
        throw new HttpError(400, 'Enter both the Mobile Legends Player ID and Zone ID')
      }
      return {
        productId: product.id,
        productName: option ? `${product.name} - ${option.name}` : product.name,
        unitPrice: option?.price ?? product.price,
        ...(item.playerId?.trim() ? { playerId: item.playerId.trim() } : {}),
      }
    }))
    const totalInCents = items.reduce(
      (sum, item) => sum + Math.round(item.unitPrice * 100),
      0,
    )
    const total = totalInCents / 100
    return orderRepository.create({
      userId: Number(userId),
      name,
      email: email.toLowerCase(),
      items,
      total,
    })
  },

  list(userId: string) {
    return orderRepository.listByUser(userId)
  },

  listAll() {
    return orderRepository.listAll()
  },

  async markStatus(orderId: string, status: 'Paid' | 'Failed') {
    const result = await paymentRepository.updateOrderAndLatestStatus(orderId, status)
    if (!result.updated) {
      const currentStatus = result.currentStatus
      if (!currentStatus) throw new HttpError(404, 'Order not found')
      if (currentStatus !== status) {
        throw new HttpError(409, 'Order payment status has already been finalized')
      }
    }
  },

  async setAdminStatus(orderId: string, status: 'Awaiting payment' | 'Paid' | 'Failed') {
    const order = await orderRepository.updateAdminStatus(orderId, status)
    if (!order) throw new HttpError(404, 'Order not found')
    return order
  },

  async requireOwnedOrder(orderId: string, userId: string) {
    const order = await orderRepository.findOwnedOrder(orderId, userId)
    if (!order) throw new HttpError(404, 'Order not found')
    if (order.status !== 'Awaiting payment') {
      throw new HttpError(409, 'This order is not awaiting payment')
    }
    return order
  },

  async findOwnedOrder(orderId: string, userId: string) {
    const order = await orderRepository.findOwnedOrder(orderId, userId)
    if (!order) throw new HttpError(404, 'Order not found')
    return order
  },
}
