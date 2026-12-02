import type { PaymentMethod, StoreOrder, WalletAccount } from '../types/store'
import { apiRequest, jsonBody } from './client'

export const walletApi = {
  account() {
    return apiRequest<WalletAccount>('/wallet')
  },
  async createTopup(amount: number, paymentMethod: PaymentMethod = 'khqr') {
    const { order } = await apiRequest<{ order: StoreOrder }>(
      '/wallet/topups',
      jsonBody('POST', { amount, paymentMethod }),
    )
    return order
  },
}
