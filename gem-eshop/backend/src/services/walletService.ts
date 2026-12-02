import { HttpError } from '../errors/httpError.js'
import { isWholeCents, toCents } from '../utils/validation.js'
import { orderRepository } from '../repositories/orderRepository.js'
import { walletRepository } from '../repositories/walletRepository.js'
import type { PaymentMethod } from '../types/payments.js'
import { authService } from './authService.js'
import { flushOrderEvents } from './orderEvents.js'
import { storeSettings } from './storeSettings.js'

export const walletService = {
  async account(userId: string) {
    await authService.assertActive(userId)
    return walletRepository.account(userId)
  },

  async createTopup(userId: string, amount: number, method: PaymentMethod) {
    await authService.assertActive(userId)
    await storeSettings.assertOrderingOpen()
    await storeSettings.assertMethodEnabled(method)
    if (!isWholeCents(amount) || amount < 1 || amount > 500) {
      throw new HttpError(400, 'Top-ups must be between $1 and $500, in whole cents')
    }
    const orderId = await walletRepository.createTopup(userId, toCents(amount), method)
    flushOrderEvents()
    const order = await orderRepository.findById(orderId)
    if (!order) throw new HttpError(500, 'Wallet top-up order could not be loaded')
    return order
  },
}
