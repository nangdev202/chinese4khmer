import { HttpError } from '../errors/httpError.js'
import { orderRepository, type OrderItem, type OrderSearch } from '../repositories/orderRepository.js'
import { orderEventRepository, type OrderEvent } from '../repositories/orderEventRepository.js'
import { transactionRepository } from '../repositories/transactionRepository.js'
import { userRepository } from '../repositories/userRepository.js'
import { authService } from './authService.js'
import { storeSettings } from './storeSettings.js'
import { BaseService } from './baseService.js'
import type { OrderPaymentMethod, OrderStatus } from '../types/payments.js'
import { catalogRepository } from '../repositories/catalogRepository.js'
import { catalogService } from './catalogService.js'
import { flushOrderEvents } from './orderEvents.js'
import { assertCodeUsable, quote } from './promotionService.js'

/** Events a customer sees on their order timeline (admin notes and internal details are left out). */
const CUSTOMER_EVENT_TYPES = new Set([
  'order.created',
  'payment.started',
  'payment.paid',
  'payment.failed',
  'payment.expired',
  'payment.refunded',
  'order.status_changed',
  'order.delivered',
])

function customerEvent(event: OrderEvent) {
  return {
    id: event.id,
    type: event.type,
    toStatus: event.toStatus,
    paymentMethod: event.paymentMethod,
    amount: event.amount,
    currency: event.currency,
    // Product name for deliveries; other messages may hold admin notes or provider errors.
    ...(event.type === 'order.delivered' && event.message ? { message: event.message } : {}),
    createdAt: event.createdAt,
  }
}

/** Refuses the order when a stock-tracked product has fewer units than requested. */
async function assertInStock(items: { productId: string; productName: string }[]) {
  const wanted = new Map<string, number>()
  for (const item of items) wanted.set(item.productId, (wanted.get(item.productId) ?? 0) + 1)
  const stock = await catalogRepository.stockFor([...wanted.keys()])
  for (const [productId, quantity] of wanted) {
    const left = stock.get(productId)
    if (left === undefined || left >= quantity) continue
    const name = items.find((item) => item.productId === productId)!.productName.split(' - ')[0]
    throw new HttpError(409, left <= 0 ? `${name} is out of stock` : `Only ${left} of ${name} left in stock`)
  }
}

type RequestedOrderItem = Pick<OrderItem, 'productId' | 'playerId'> & {
  optionId?: string
}

/** Looks up each requested item at its list price (no promotions yet). */
async function resolveItems(requestedItems: RequestedOrderItem[]) {
  return Promise.all(requestedItems.map(async (item) => {
    const product = await catalogService.getBase(item.productId)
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
    return { product, option, item }
  }))
}

export const orderService = {
  /** Cart prices with live sales and an optional coupon code (nothing is reserved). */
  async quote(requestedItems: RequestedOrderItem[], code?: string, userId?: string) {
    const resolved = await resolveItems(requestedItems)
    return quote(
      resolved.map(({ product, option }) => ({ id: product.id, category: product.category, listPrice: option?.price ?? product.price })),
      { code, userId: userId && /^[1-9]\d*$/.test(userId) ? Number(userId) : undefined },
    )
  },

  async create(
    userId: string,
    name: string,
    email: string,
    requestedItems: RequestedOrderItem[],
    paymentMethod: OrderPaymentMethod = 'khqr',
    promotionCode?: string,
    /**
     * `counter`: a POS sale by staff, which ignores the online-ordering pause and online method
     * switches. `customerLimit: false` skips per-customer code limits (shared walk-in account).
     */
    options: { counter?: boolean; customerLimit?: boolean } = {},
  ) {
    if (!/^[1-9]\d*$/.test(userId) || !Number.isSafeInteger(Number(userId))) {
      throw new HttpError(401, 'Invalid user session')
    }
    if (!options.counter) {
      if (paymentMethod === 'cash') throw new HttpError(400, 'Cash is only accepted in store')
      await authService.assertActive(userId)
      await storeSettings.assertOrderingOpen()
      await storeSettings.assertMethodEnabled(paymentMethod)
    }
    const resolved = await resolveItems(requestedItems)
    for (const { product, item } of resolved) {
      if (product.category === 'Top-up' && !item.playerId?.trim()) {
        throw new HttpError(400, `Player ID is required for ${product.name}`)
      }
      if (product.id === 'mlbb-kh' && !/^\d+\(\d+\)$/.test(item.playerId?.trim() ?? '')) {
        throw new HttpError(400, 'Enter both the Mobile Legends Player ID and Zone ID')
      }
    }
    const priced = await quote(
      resolved.map(({ product, option }) => ({ id: product.id, category: product.category, listPrice: option?.price ?? product.price })),
      { code: promotionCode, userId: options.customerLimit === false ? undefined : Number(userId) },
    )
    assertCodeUsable(priced)
    const items = resolved.map(({ product, option, item }, index) => ({
      productId: product.id,
      productName: option ? `${product.name} - ${option.name}` : product.name,
      unitPrice: priced.lines[index].unitPrice,
      listPrice: priced.lines[index].listPrice,
      ...(priced.lines[index].promotionId ? { promotionId: priced.lines[index].promotionId } : {}),
      ...(item.playerId?.trim() ? { playerId: item.playerId.trim() } : {}),
    }))
    await assertInStock(items)
    const order = await orderRepository.create({
      userId: Number(userId),
      name,
      email: email.toLowerCase(),
      items,
      subtotal: priced.subtotal,
      total: priced.total,
      paymentMethod,
      ...(priced.discount ? { discount: priced.discount } : {}),
      ...(options.customerLimit === false ? { checkCustomerLimit: false } : {}),
    })
    flushOrderEvents()
    return order
  },

  list(userId: string) {
    return orderRepository.listByUser(userId)
  },

  /** Pays one of the customer's unpaid orders from their wallet balance. */
  async payWithWallet(orderId: string, userId: string) {
    await authService.assertActive(userId)
    await storeSettings.assertMethodEnabled('wallet')
    const order = await orderRepository.payWithWallet(orderId, userId)
    flushOrderEvents()
    return order
  },

  /** Cancels one of the customer's unpaid orders. */
  async cancel(orderId: string, userId: string) {
    await authService.assertActive(userId)
    const order = await orderRepository.cancelByCustomer(orderId, userId)
    flushOrderEvents()
    return order
  },

  listAll() {
    return orderRepository.listAll()
  },

  search(filter: OrderSearch) {
    return orderRepository.search(filter)
  },

  /** A customer's order with its items, delivered codes, and a customer-safe timeline. */
  async detailForCustomer(orderId: string, userId: string) {
    const order = await this.findOwnedOrder(orderId, userId)
    const [lines, events] = await Promise.all([orderRepository.lines(orderId), orderEventRepository.listByOrder(orderId)])
    return {
      order,
      items: lines.map((line) => ({
        ...line,
        // Delivery details stay hidden until the item is marked delivered.
        delivery: line.delivery.status === 'Delivered' ? line.delivery : { status: 'Pending' as const },
      })),
      events: events.filter((event) => CUSTOMER_EVENT_TYPES.has(event.type)).map(customerEvent),
    }
  },

  /** Everything about an order for the admin panel. */
  async adminDetail(orderId: string) {
    const order = await orderRepository.findById(orderId)
    if (!order) throw new HttpError(404, 'Order not found')
    const [items, payments, events, customer] = await Promise.all([
      orderRepository.lines(orderId),
      transactionRepository.listByOrder(orderId),
      orderEventRepository.listByOrder(orderId),
      userRepository.findAdminView(order.userId),
    ])
    return { order, items, payments, events, customer }
  },

  async deliver(orderId: string, lineId: string, delivery: { status: 'Pending' | 'Delivered'; data?: string }, actorUserId: string) {
    const result = await orderRepository.deliverLine(orderId, lineId, delivery, actorUserId)
    if (result === 'not_found') throw new HttpError(404, 'Order item not found')
    if (result === 'not_paid') throw new HttpError(409, 'Only paid orders can be delivered')
    flushOrderEvents()
    return this.adminDetail(orderId)
  },

  async setAdminStatus(orderId: string, status: OrderStatus, actorUserId: string, note?: string) {
    const order = await orderRepository.updateAdminStatus(orderId, status, actorUserId, note)
    if (!order) throw new HttpError(404, 'Order not found')
    flushOrderEvents()
    return order
  },

  /** Timeline of an order (creation, payment attempts, status changes). */
  events(orderId: string) {
    return orderEventRepository.listByOrder(orderId)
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
